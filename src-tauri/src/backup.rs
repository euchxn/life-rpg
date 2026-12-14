// 자동 백업: 고른 폴더에 날짜별 파일 하나씩. 우리가 만든 이름의 파일만 건드린다.
use chrono::{Datelike, NaiveDateTime};
use serde_json::Value;
use std::{fs, path::Path};

pub const KEEP: usize = 14; // 남겨 두는 날 수
const MAX_BYTES: usize = 5 * 1024 * 1024;

pub fn file_name(now: NaiveDateTime) -> String {
    format!("life-rpg-backup-{:04}-{:02}-{:02}.json", now.year(), now.month(), now.day())
}
// life-rpg-backup-YYYY-MM-DD.json
fn is_ours(name: &str) -> bool {
    let Some(mid) = name.strip_prefix("life-rpg-backup-").and_then(|s| s.strip_suffix(".json")) else { return false };
    let b = mid.as_bytes();
    mid.len() == 10 && b.iter().enumerate().all(|(i, c)| if i == 4 || i == 7 { *c == b'-' } else { c.is_ascii_digit() })
}
// 화면에서 온 기록. Life RPG 기록처럼 생긴 것만 받는다.
pub fn looks_valid(json: &str) -> bool {
    if json.is_empty() || json.len() > MAX_BYTES {
        return false;
    }
    match serde_json::from_str::<Value>(json) {
        Ok(Value::Object(o)) => o.get("version").is_some_and(|v| v.is_i64() || v.is_u64()) && o.get("name").is_some_and(Value::is_string),
        _ => false,
    }
}

// 성공하면 쓴 파일 이름을 돌려준다.
pub fn write(dir: &str, json: &str, now: NaiveDateTime) -> Option<String> {
    let dir = Path::new(dir);
    if dir.as_os_str().is_empty() || !looks_valid(json) || !dir.is_dir() {
        return None;
    }
    let name = file_name(now);
    let file = dir.join(&name);
    let tmp = dir.join(format!("{name}.tmp"));
    fs::write(&tmp, json).ok()?;
    fs::rename(&tmp, &file).ok()?; // 쓰다가 꺼져도 어제까지의 파일은 멀쩡하다
    let mut ours: Vec<String> = fs::read_dir(dir)
        .ok()?
        .filter_map(|e| e.ok()?.file_name().into_string().ok())
        .filter(|n| is_ours(n))
        .collect();
    ours.sort();
    let extra = ours.len().saturating_sub(KEEP);
    for old in &ours[..extra] {
        let _ = fs::remove_file(dir.join(old));
    }
    Some(name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    const GOOD: &str = r#"{"version":8,"name":"테스터"}"#;
    fn at(m: u32, d: u32, h: u32) -> NaiveDateTime {
        NaiveDate::from_ymd_opt(2026, m, d).unwrap().and_hms_opt(h, 0, 0).unwrap()
    }
    fn tmp(tag: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("life-rpg-backup-test-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }
    fn names(dir: &Path) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        v.sort();
        v
    }

    #[test]
    fn one_file_a_day_overwritten_the_same_day() {
        let dir = tmp("day");
        let d = dir.to_str().unwrap();
        assert_eq!(write(d, GOOD, at(12, 15, 9)).unwrap(), "life-rpg-backup-2026-12-15.json");
        write(d, r#"{"version":8,"name":"둘째"}"#, at(12, 15, 21)).unwrap();
        assert_eq!(names(&dir), ["life-rpg-backup-2026-12-15.json"]);
        assert!(fs::read_to_string(dir.join("life-rpg-backup-2026-12-15.json")).unwrap().contains("둘째"));
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn keeps_the_newest_14_and_leaves_other_files_alone() {
        let dir = tmp("keep");
        fs::write(dir.join("my-notes.txt"), "keep").unwrap();
        fs::write(dir.join("life-rpg-backup-old.json"), "keep").unwrap();
        for d in 1..=20 {
            write(dir.to_str().unwrap(), GOOD, at(11, d, 12)).unwrap();
        }
        let files = names(&dir);
        assert_eq!(files.iter().filter(|f| is_ours(f)).count(), KEEP);
        assert!(files.contains(&"life-rpg-backup-2026-11-20.json".to_string()));
        assert!(!files.contains(&"life-rpg-backup-2026-11-06.json".to_string()));
        assert!(files.contains(&"my-notes.txt".to_string()) && files.contains(&"life-rpg-backup-old.json".to_string()));
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn rejects_things_that_are_not_a_record_and_missing_folders() {
        let dir = tmp("bad");
        let d = dir.to_str().unwrap();
        let huge = "x".repeat(6 * 1024 * 1024);
        for bad in ["", "not json", "[]", r#"{"name":"x"}"#, r#"{"version":"8","name":"x"}"#, huge.as_str()] {
            assert!(write(d, bad, at(12, 15, 9)).is_none());
        }
        assert!(write(dir.join("nope").to_str().unwrap(), GOOD, at(12, 15, 9)).is_none());
        assert!(write("", GOOD, at(12, 15, 9)).is_none());
        assert!(names(&dir).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }
}
