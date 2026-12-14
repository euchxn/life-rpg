// 알림을 언제 울릴지 정하는 부분. 창 없이도 시험할 수 있게 따로 둔다.
use chrono::{Datelike, Duration, NaiveDateTime, Timelike};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;

const LATE_MINUTES: i64 = 15; // 이보다 늦었으면 울리지 않는다 (컴퓨터를 늦게 켠 경우)

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    pub at: String,
    pub title: String,
    pub body: String,
    pub done: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Schedule {
    pub day_key: String,
    pub day_start: u32,
    pub items: Vec<Item>,
}

fn digits(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit())
}
// "HH:MM" (00:00 ~ 23:59)
fn clock(s: &str) -> Option<(i64, i64)> {
    if s.len() != 5 || s.as_bytes()[2] != b':' || !digits(&s[..2]) || !digits(&s[3..]) {
        return None;
    }
    let (h, m) = (s[..2].parse::<i64>().ok()?, s[3..].parse::<i64>().ok()?);
    (h <= 23 && m <= 59).then_some((h, m))
}
// "YYYY-MM-DD"
fn is_day(s: &str) -> bool {
    let b = s.as_bytes();
    s.len() == 10 && b[4] == b'-' && b[7] == b'-' && digits(&s[..4]) && digits(&s[5..7]) && digits(&s[8..])
}
fn date_key(d: NaiveDateTime) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), d.month(), d.day())
}
// 화면 쪽 규칙과 같다: 하루는 정한 시각(기본 새벽 4시)에 바뀐다.
pub fn day_key(now: NaiveDateTime, hour: u32) -> String {
    date_key(now - Duration::hours(hour as i64))
}
fn text(v: Option<&Value>, max: usize) -> String {
    v.and_then(Value::as_str).map(|s| s.chars().take(max).collect()).unwrap_or_default()
}

// 화면에서 온 값은 믿지 않는다: 모양이 맞는 것만 골라 새로 만든다.
pub fn clean(raw: &Value) -> Option<Schedule> {
    let day = raw.get("dayKey")?.as_str()?;
    let list = raw.get("items")?.as_array()?;
    if !is_day(day) {
        return None;
    }
    let items = list
        .iter()
        .filter_map(|i| {
            let id = i.get("id")?.as_str()?;
            let at = i.get("at")?.as_str()?;
            if id.chars().count() > 40 || clock(at).is_none() {
                return None;
            }
            let title = text(i.get("title"), 40);
            Some(Item {
                id: id.to_string(),
                at: at.to_string(),
                title: if title.is_empty() { "Life RPG".into() } else { title },
                body: text(i.get("body"), 120),
                done: i.get("done").and_then(Value::as_bool) == Some(true),
            })
        })
        .take(20)
        .collect();
    let day_start = raw.get("dayStart").and_then(Value::as_u64).filter(|h| *h <= 12).unwrap_or(4) as u32;
    Some(Schedule { day_key: day.to_string(), day_start, items })
}

// 지금 울려야 할 알림들. fired에 울린 것을 적어 두어 같은 날 두 번 울리지 않는다.
pub fn due(schedule: Option<&Schedule>, now: NaiveDateTime, fired: &mut HashSet<String>) -> Vec<Item> {
    let Some(schedule) = schedule else { return vec![] };
    let today = date_key(now);
    let minutes = (now.hour() * 60 + now.minute()) as i64;
    let same_day = schedule.day_key == day_key(now, schedule.day_start); // done 표시는 그날에만 맞는 말이다
    let mut out = vec![];
    for item in &schedule.items {
        let Some((h, m)) = clock(&item.at) else { continue };
        let late = minutes - (h * 60 + m);
        let key = format!("{today} {} {}", item.id, item.at);
        if !(0..=LATE_MINUTES).contains(&late) || fired.contains(&key) {
            continue;
        }
        fired.insert(key);
        if same_day && item.done {
            continue;
        }
        out.push(item.clone());
    }
    fired.retain(|k| k.starts_with(&today));
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;
    use serde_json::json;

    fn at(h: u32, m: u32, d: u32) -> NaiveDateTime {
        NaiveDate::from_ymd_opt(2026, 12, d).unwrap().and_hms_opt(h, m, 0).unwrap()
    }
    fn item(id: &str, time: &str, done: bool) -> Value {
        json!({ "id": id, "at": time, "title": "Life RPG", "body": id, "done": done })
    }
    fn sched(items: Vec<Value>) -> Schedule {
        clean(&json!({ "dayKey": "2026-12-15", "items": items })).unwrap()
    }
    fn ids(v: Vec<Item>) -> Vec<String> {
        v.into_iter().map(|i| i.id).collect()
    }

    #[test]
    fn day_changes_at_the_set_hour() {
        assert_eq!(day_key(at(3, 59, 15), 4), "2026-12-14");
        assert_eq!(day_key(at(4, 0, 15), 4), "2026-12-15");
        assert_eq!(day_key(at(0, 30, 15), 0), "2026-12-15");
    }
    #[test]
    fn rings_once_when_the_time_comes() {
        let s = sched(vec![item("a", "08:00", false), item("b", "20:00", false)]);
        let mut fired = HashSet::new();
        assert!(due(Some(&s), at(7, 59, 15), &mut fired).is_empty());
        assert_eq!(ids(due(Some(&s), at(8, 0, 15), &mut fired)), ["a"]);
        assert!(due(Some(&s), at(8, 1, 15), &mut fired).is_empty());
        assert_eq!(ids(due(Some(&s), at(20, 3, 15), &mut fired)), ["b"]);
        assert_eq!(ids(due(Some(&s), at(8, 0, 16), &mut fired)), ["a"]);
    }
    #[test]
    fn skips_when_far_too_late() {
        let s = sched(vec![item("a", "08:00", false)]);
        assert!(due(Some(&s), at(8, 30, 15), &mut HashSet::new()).is_empty());
        assert_eq!(ids(due(Some(&s), at(8, 10, 15), &mut HashSet::new())), ["a"]);
    }
    #[test]
    fn done_today_is_quiet_but_rings_next_day() {
        let s = sched(vec![item("a", "08:00", true)]);
        assert!(due(Some(&s), at(8, 0, 15), &mut HashSet::new()).is_empty());
        assert_eq!(ids(due(Some(&s), at(8, 0, 16), &mut HashSet::new())), ["a"]);
        assert!(due(None, at(8, 0, 15), &mut HashSet::new()).is_empty());
    }
    #[test]
    fn clean_keeps_only_well_formed_values() {
        assert!(clean(&Value::Null).is_none());
        assert!(clean(&json!({ "dayKey": "x", "items": [] })).is_none());
        assert!(clean(&json!({ "dayKey": "2026-12-15", "items": "x" })).is_none());
        let c = clean(&json!({ "dayKey": "2026-12-15", "dayStart": 6, "extra": 1,
            "items": [item("a", "08:00", false), { "id": "b", "at": "99:99" }, item("c", "09:00", false), 5] }))
        .unwrap();
        assert_eq!(c.items.iter().map(|i| i.id.as_str()).collect::<Vec<_>>(), ["a", "c"]);
        assert_eq!(c.day_start, 6);
        let long = clean(&json!({ "dayKey": "2026-12-15", "items": [{ "id": "a", "at": "08:00", "body": "가".repeat(500) }] })).unwrap();
        assert_eq!(long.items[0].body.chars().count(), 120);
        assert_eq!(long.items[0].title, "Life RPG");
        let many: Vec<Value> = (0..50).map(|i| item(&format!("i{i}"), "08:00", false)).collect();
        assert_eq!(sched(many).items.len(), 20);
        assert_eq!(clean(&json!({ "dayKey": "2026-12-15", "dayStart": 99, "items": [] })).unwrap().day_start, 4);
    }
}
