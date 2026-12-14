// 예전(Electron) 버전의 기록 읽기. 예전 버전은 기록을 크롬 방식의 저장소(leveldb)에 두었다.
// 원본은 건드리지 않고, 복사본을 열어서 읽는다.
use rusty_leveldb::{LdbIterator, Options, DB};
use std::{fs, path::Path};

pub struct Found {
    pub state: Option<String>, // life-rpg-v1 (기록)
    pub ui: Option<String>,    // life-rpg-ui (테마, 언어 등)
}

// 크롬은 값을 첫 바이트로 구분해 저장한다: 0이면 UTF-16, 1이면 Latin-1.
fn decode(v: &[u8]) -> Option<String> {
    match v.split_first()? {
        (0, rest) => {
            let units: Vec<u16> = rest.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
            String::from_utf16(&units).ok()
        }
        (1, rest) => Some(rest.iter().map(|b| *b as char).collect()),
        _ => None,
    }
}

// dir: leveldb 폴더, scratch: 복사본을 둘 빈 폴더
pub fn read(dir: &Path, scratch: &Path) -> Option<Found> {
    if !dir.join("CURRENT").is_file() {
        return None;
    }
    let _ = fs::remove_dir_all(scratch);
    fs::create_dir_all(scratch).ok()?;
    for entry in fs::read_dir(dir).ok()?.flatten() {
        let name = entry.file_name();
        if name != "LOCK" && entry.path().is_file() {
            let _ = fs::copy(entry.path(), scratch.join(&name));
        }
    }
    let mut found = Found { state: None, ui: None };
    {
        let mut db = DB::open(scratch, Options::default()).ok()?;
        let mut it = db.new_iter().ok()?;
        while let Some((key, value)) = it.next() {
            // 열쇠 모양: "_file://" 0 1 "life-rpg-v1"
            if !key.starts_with(b"_file://") {
                continue;
            }
            if key.ends_with(b"\x01life-rpg-v1") {
                found.state = decode(&value);
            } else if key.ends_with(b"\x01life-rpg-ui") {
                found.ui = decode(&value);
            }
        }
    }
    let _ = fs::remove_dir_all(scratch);
    Some(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_both_chrome_string_forms() {
        assert_eq!(decode(&[1, b'a', b'b']).unwrap(), "ab");
        let mut utf16 = vec![0u8];
        for u in "가a".encode_utf16() {
            utf16.extend_from_slice(&u.to_le_bytes());
        }
        assert_eq!(decode(&utf16).unwrap(), "가a");
        assert!(decode(&[]).is_none());
        assert!(decode(&[7, 1]).is_none());
    }
    #[test]
    fn reads_what_chrome_style_storage_holds_and_leaves_the_original_alone() {
        let base = std::env::temp_dir().join(format!("life-rpg-legacy-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let (dir, scratch) = (base.join("leveldb"), base.join("scratch"));
        {
            let mut db = DB::open(&dir, Options::default()).unwrap();
            let mut state = vec![0u8];
            for u in r#"{"version":8,"name":"용사"}"#.encode_utf16() {
                state.extend_from_slice(&u.to_le_bytes());
            }
            db.put(b"_file://\x00\x01life-rpg-v1", &state).unwrap();
            db.put(b"_file://\x00\x01life-rpg-ui", b"\x01{\"lang\":\"ko\"}").unwrap();
            db.put(b"_https://example.com\x00\x01life-rpg-v1", b"\x01other").unwrap();
            db.flush().unwrap();
        }
        let before = fs::read_dir(&dir).unwrap().count();
        let found = read(&dir, &scratch).unwrap();
        assert_eq!(found.state.unwrap(), r#"{"version":8,"name":"용사"}"#);
        assert_eq!(found.ui.unwrap(), r#"{"lang":"ko"}"#);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), before);
        assert!(!scratch.exists());
        assert!(read(&base.join("missing"), &scratch).is_none());
        fs::remove_dir_all(base).unwrap();
    }
    // 실제 예전 버전 폴더로 확인할 때만 쓴다: LIFE_RPG_REAL_LEGACY=<leveldb 폴더> cargo test -- --ignored
    #[test]
    #[ignore]
    fn reads_a_real_old_install() {
        let dir = std::path::PathBuf::from(std::env::var("LIFE_RPG_REAL_LEGACY").unwrap());
        let scratch = std::env::temp_dir().join(format!("life-rpg-legacy-real-{}", std::process::id()));
        let found = read(&dir, &scratch).unwrap();
        let state: serde_json::Value = serde_json::from_str(&found.state.unwrap()).unwrap();
        assert!(state["version"].is_u64() && state["name"].is_string());
        println!("version {} / ui {}", state["version"], found.ui.is_some());
    }
}
