// 데스크톱 창. 화면 코드는 브라우저용과 완전히 같다 (index.html을 그대로 연다).
// 여기서 더하는 것: 알림, 컴퓨터를 켤 때 같이 켜기, 닫아도 작업 표시줄 구석에 남기, 자동 백업.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup;
mod legacy;
mod reminders;

use chrono::Local;
use serde_json::{json, Value};
use std::{collections::HashSet, fs, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt as _;
use tauri_plugin_opener::OpenerExt as _;
use tauri_plugin_updater::UpdaterExt as _;

const FEEDBACK_URL: &str = "https://github.com/euchxn/life-rpg/issues";
const THEMES: [&str; 5] = ["midnight", "forest", "ember", "ocean", "light"];

// 창 밖에 뜨는 글자 (구석 아이콘 메뉴, 시험 알림, 폴더 고르는 창)
struct Text {
    open: &'static str,
    quit: &'static str,
    test: &'static str,
    focus: &'static str,
    pick: &'static str,
    save: &'static str,
}
fn text(lang: &str) -> Text {
    if lang == "ko" {
        Text { open: "Life RPG 열기", quit: "끝내기", test: "알림은 이렇게 떠요. 누르면 창이 열려요.", focus: "집중 시간이 끝났어요. 했다면 완료를 누르러 오세요.", pick: "백업 폴더 고르기", save: "기록 내보내기" }
    } else {
        Text { open: "Open Life RPG", quit: "Quit", test: "This is how reminders look. Click to open the window.", focus: "Focus time is up. If you did it, come and press Done.", pick: "Choose a backup folder", save: "Export data" }
    }
}

// ---------- 이 컴퓨터의 설정 (기록과 따로 둔다: 내보내기 파일에 들어가지 않는다) ----------
#[derive(Clone)]
struct Prefs {
    auto_launch: bool,
    keep_in_tray: bool,
    lang: String,
    theme: String,
    backup_dir: Option<String>,
    last_backup: Option<i64>,
}
impl Default for Prefs {
    fn default() -> Self {
        Prefs { auto_launch: false, keep_in_tray: false, lang: "en".into(), theme: "midnight".into(), backup_dir: None, last_backup: None }
    }
}

struct Inner {
    prefs: Prefs,
    schedule: Option<reminders::Schedule>, // 화면이 넘겨준 알림 목록
    fired: HashSet<String>,                // 오늘 이미 울린 알림
    quitting: bool,
    focus_end: Option<i64>, // 집중 타이머가 끝나는 시각 (ms)
    data_dir: PathBuf,
    legacy_dirs: Vec<PathBuf>, // 예전 버전의 기록이 있을 수 있는 곳
    dev: bool,                 // 설치본이 아니라 개발 폴더에서 돌리는 중
    smoke: bool,               // 자동 점검 중
}
struct Shared(Mutex<Inner>);
impl Shared {
    fn lock(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }
}

// 파일에서 읽은 값은 믿지 않는다: 모양이 맞는 것만 받는다.
fn parse_prefs(raw: &Value) -> (Prefs, Option<reminders::Schedule>) {
    let mut p = Prefs::default();
    if let Some(b) = raw.get("autoLaunch").and_then(Value::as_bool) {
        p.auto_launch = b;
    }
    if let Some(b) = raw.get("keepInTray").and_then(Value::as_bool) {
        p.keep_in_tray = b;
    }
    if let Some(l) = raw.get("lang").and_then(Value::as_str).filter(|l| *l == "en" || *l == "ko") {
        p.lang = l.into();
    }
    if let Some(t) = raw.get("theme").and_then(Value::as_str).filter(|t| THEMES.contains(t)) {
        p.theme = t.into();
    }
    p.backup_dir = raw.get("backupDir").and_then(Value::as_str).filter(|s| !s.is_empty()).map(String::from);
    p.last_backup = raw.get("lastBackup").and_then(Value::as_f64).map(|n| n as i64);
    (p, raw.get("schedule").and_then(reminders::clean))
}
fn load_prefs(inner: &mut Inner) {
    // 처음 켜는 새 버전이면 예전 버전의 설정을 이어받는다.
    let mut files = vec![inner.data_dir.join("desktop.json")];
    files.extend(inner.legacy_dirs.iter().map(|d| d.join("desktop.json")));
    for file in files {
        let Ok(raw) = fs::read_to_string(&file) else { continue };
        let Ok(value) = serde_json::from_str::<Value>(&raw) else { continue };
        (inner.prefs, inner.schedule) = parse_prefs(&value);
        return;
    }
}
fn save_prefs(inner: &Inner) {
    let p = &inner.prefs;
    let body = json!({
        "autoLaunch": p.auto_launch, "keepInTray": p.keep_in_tray, "lang": p.lang, "theme": p.theme,
        "backupDir": p.backup_dir, "lastBackup": p.last_backup, "schedule": inner.schedule,
    });
    let _ = fs::create_dir_all(&inner.data_dir);
    let _ = fs::write(inner.data_dir.join("desktop.json"), body.to_string()); // 저장하지 못해도 프로그램은 계속 돈다
}
// 설치한 프로그램에서만 등록한다 (개발 중에는 개발 폴더의 실행 파일이 등록되어 버린다).
fn can_auto_launch(inner: &Inner) -> bool {
    !inner.dev && !inner.smoke
}
fn public_prefs(app: &AppHandle, inner: &Inner) -> Value {
    let p = &inner.prefs;
    json!({
        "autoLaunch": p.auto_launch, "keepInTray": p.keep_in_tray, "lang": p.lang, "theme": p.theme,
        "backupDir": p.backup_dir, "lastBackup": p.last_backup,
        "canAutoLaunch": can_auto_launch(inner), "version": app.package_info().version.to_string(),
    })
}

fn apply_auto_launch(app: &AppHandle, inner: &Inner) {
    if !can_auto_launch(inner) {
        return;
    }
    let auto = app.autolaunch();
    let _ = if inner.prefs.auto_launch { auto.enable() } else { auto.disable() };
}

fn show_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}
fn quit(app: &AppHandle) {
    app.state::<Shared>().lock().quitting = true;
    app.exit(0);
}

// "닫아도 켜 두기"가 켜져 있을 때만 구석 아이콘을 둔다. 메뉴 글자는 지금 언어로.
fn apply_tray(app: &AppHandle, keep: bool, lang: &str, smoke: bool) {
    if smoke {
        return;
    }
    if !keep {
        let _ = app.remove_tray_by_id("main");
        return;
    }
    let t = text(lang);
    let menu = (|| -> tauri::Result<Menu<tauri::Wry>> {
        let open = MenuItem::with_id(app, "open", t.open, true, None::<&str>)?;
        let quit = MenuItem::with_id(app, "quit", t.quit, true, None::<&str>)?;
        Menu::with_items(app, &[&open, &PredefinedMenuItem::separator(app)?, &quit])
    })();
    let Ok(menu) = menu else { return };
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_menu(Some(menu));
        return;
    }
    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Life RPG")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_window(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    let _ = builder.build(app);
}

// ---------- 알림 ----------
#[cfg(windows)]
fn notify(app: &AppHandle, dev: bool, title: &str, body: &str) -> bool {
    use tauri_winrt_notification::Toast;
    // 설치본은 자기 이름으로, 개발 중에는 윈도우에 등록된 이름을 빌려서 띄운다.
    let id = if dev { Toast::POWERSHELL_APP_ID.to_string() } else { app.config().identifier.clone() };
    let handle = app.clone();
    Toast::new(&id)
        .title(title)
        .text1(body)
        .on_activated(move |_| {
            show_window(&handle);
            Ok(())
        })
        .show()
        .is_ok()
}
#[cfg(not(windows))]
fn notify(_app: &AppHandle, _dev: bool, _title: &str, _body: &str) -> bool {
    false
}
fn tick(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let (items, dev) = {
        let mut guard = shared.lock();
        let inner = &mut *guard;
        (reminders::due(inner.schedule.as_ref(), Local::now().naive_local(), &mut inner.fired), inner.dev)
    };
    for item in items {
        notify(app, dev, &item.title, &item.body);
    }
}

// ---------- 화면에서 오는 요청. 정해진 값만 받는다. ----------
#[tauri::command]
fn desktop_get(app: AppHandle, shared: State<Shared>) -> Value {
    public_prefs(&app, &shared.lock())
}
#[tauri::command]
fn desktop_set(app: AppHandle, shared: State<Shared>, key: String, value: Value) -> Option<Value> {
    let (out, keep, lang, smoke) = {
        let mut inner = shared.lock();
        match (key.as_str(), &value) {
            ("autoLaunch", Value::Bool(b)) => inner.prefs.auto_launch = *b,
            ("keepInTray", Value::Bool(b)) => inner.prefs.keep_in_tray = *b,
            ("lang", Value::String(s)) if s == "en" || s == "ko" => inner.prefs.lang = s.clone(),
            ("theme", Value::String(s)) if THEMES.contains(&s.as_str()) => inner.prefs.theme = s.clone(),
            _ => return None,
        }
        save_prefs(&inner);
        apply_auto_launch(&app, &inner);
        (public_prefs(&app, &inner), inner.prefs.keep_in_tray, inner.prefs.lang.clone(), inner.smoke)
    };
    apply_tray(&app, keep, &lang, smoke);
    Some(out)
}
#[tauri::command]
fn desktop_schedule(shared: State<Shared>, schedule: Value) {
    let mut inner = shared.lock();
    inner.schedule = reminders::clean(&schedule);
    save_prefs(&inner);
}
// 집중 타이머: 끝나는 시각에 창을 보고 있지 않으면 알린다. 그 사이에 바뀌거나 멈추면 조용히 넘어간다.
#[tauri::command]
fn desktop_focus(app: AppHandle, shared: State<Shared>, at: Option<i64>) {
    let now = Local::now().timestamp_millis();
    let at = at.filter(|t| *t > now && *t - now <= 61 * 60 * 1000);
    let smoke = {
        let mut inner = shared.lock();
        if inner.focus_end == at {
            return;
        }
        inner.focus_end = at;
        inner.smoke
    };
    let Some(end) = at.filter(|_| !smoke) else { return };
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis((end - now) as u64));
        let (current, dev, lang) = {
            let state = app.state::<Shared>();
            let mut inner = state.lock();
            let current = inner.focus_end == Some(end);
            if current {
                inner.focus_end = None;
            }
            (current, inner.dev, inner.prefs.lang.clone())
        };
        // 컴퓨터가 잠들었다 한참 뒤에 깨어난 경우에는 울리지 않는다
        let late = Local::now().timestamp_millis() - end > 5 * 60 * 1000;
        let watching = app.get_webview_window("main").is_some_and(|w| w.is_focused().unwrap_or(false));
        if current && !late && !watching {
            notify(&app, dev, "Life RPG", text(&lang).focus);
        }
    });
}
#[tauri::command]
fn desktop_test(app: AppHandle, shared: State<Shared>) -> bool {
    let (smoke, dev, lang) = {
        let inner = shared.lock();
        (inner.smoke, inner.dev, inner.prefs.lang.clone())
    };
    !smoke && notify(&app, dev, "Life RPG", text(&lang).test)
}
// 백업 폴더는 본인이 폴더 고르는 창에서 직접 고른 것만 쓴다 (화면이 경로를 정할 수 없다).
#[tauri::command(async)]
fn desktop_backup_dir(app: AppHandle, shared: State<Shared>, action: String) -> Option<Value> {
    match action.as_str() {
        "clear" => shared.lock().prefs.backup_dir = None,
        "choose" => {
            let (smoke, lang) = {
                let inner = shared.lock();
                (inner.smoke, inner.prefs.lang.clone())
            };
            let picked = if smoke {
                std::env::var("LIFE_RPG_BACKUP_DIR").ok().map(PathBuf::from)
            } else {
                app.dialog().file().set_title(text(&lang).pick).blocking_pick_folder().and_then(|p| p.into_path().ok())
            };
            match picked {
                Some(dir) => shared.lock().prefs.backup_dir = Some(dir.to_string_lossy().into_owned()),
                None => return Some(public_prefs(&app, &shared.lock())),
            }
        }
        _ => return None,
    }
    let inner = shared.lock();
    save_prefs(&inner);
    Some(public_prefs(&app, &inner))
}
#[tauri::command]
fn desktop_backup(shared: State<Shared>, json: String) -> Value {
    let mut inner = shared.lock();
    let Some(dir) = inner.prefs.backup_dir.clone() else { return json!({ "ok": false }) };
    let now = Local::now();
    if backup::write(&dir, &json, now.naive_local()).is_none() {
        return json!({ "ok": false });
    }
    inner.prefs.last_backup = Some(now.timestamp_millis());
    save_prefs(&inner);
    json!({ "ok": true, "at": now.timestamp_millis() })
}
#[tauri::command]
fn desktop_feedback(app: AppHandle, shared: State<Shared>) -> bool {
    !shared.lock().smoke && app.opener().open_url(FEEDBACK_URL, None::<&str>).is_ok()
}
// 내보내기: 저장할 곳은 본인이 저장 창에서 고른다. 화면은 파일 이름만 제안한다.
#[tauri::command(async)]
fn desktop_save_file(app: AppHandle, shared: State<Shared>, name: String, text_body: String) -> bool {
    let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.')).take(60).collect();
    if safe.is_empty() || text_body.len() > 8 * 1024 * 1024 {
        return false;
    }
    let (smoke, lang) = {
        let inner = shared.lock();
        (inner.smoke, inner.prefs.lang.clone())
    };
    let target = if smoke {
        std::env::var("LIFE_RPG_SAVE_DIR").ok().map(|d| PathBuf::from(d).join(&safe))
    } else {
        app.dialog()
            .file()
            .set_title(text(&lang).save)
            .set_file_name(&safe)
            .add_filter("JSON", &["json"])
            .blocking_save_file()
            .and_then(|p| p.into_path().ok())
    };
    target.is_some_and(|path| fs::write(path, text_body).is_ok())
}
// 예전(Electron) 버전의 기록. 새 버전을 처음 켰을 때 화면이 한 번 물어본다.
#[tauri::command(async)]
fn desktop_legacy(shared: State<Shared>) -> Value {
    let (dirs, scratch) = {
        let inner = shared.lock();
        (inner.legacy_dirs.clone(), inner.data_dir.join("legacy-scratch"))
    };
    for dir in dirs {
        for sub in [dir.join("leveldb"), dir.join("Local Storage").join("leveldb")] {
            if let Some(found) = legacy::read(&sub, &scratch) {
                if found.state.is_some() {
                    return json!({ "state": found.state, "ui": found.ui });
                }
            }
        }
    }
    json!({ "state": null, "ui": null })
}

// ---------- 새 버전 ----------
// 확인만 한다. 받아서 까는 것은 본인이 "업데이트"를 눌렀을 때만 (update_install).
// 받은 파일은 프로그램에 들어 있는 공개 열쇠로 서명을 확인한 뒤에만 깔린다.
fn updates_off(app: &AppHandle) -> bool {
    let shared = app.state::<Shared>();
    let inner = shared.lock();
    inner.dev || inner.smoke // 개발 폴더에서는 인터넷에 묻지 않는다
}
#[tauri::command]
async fn update_check(app: AppHandle) -> Option<Value> {
    if updates_off(&app) {
        return None;
    }
    let update = app.updater().ok()?.check().await.ok()??;
    Some(json!({ "version": update.version }))
}
#[tauri::command]
async fn update_install(app: AppHandle) -> bool {
    if updates_off(&app) {
        return false;
    }
    let Ok(updater) = app.updater() else { return false };
    let Ok(Some(update)) = updater.check().await else { return false };
    if update.download_and_install(|_, _| {}, || {}).await.is_err() {
        return false;
    }
    app.restart()
}

// 창 제목 줄을 화면의 상단 바가 대신한다: 끌기, 최소화, 최대화, 닫기.
#[tauri::command]
fn win_drag(window: WebviewWindow) {
    let _ = window.start_dragging();
}
#[tauri::command]
fn win_minimize(window: WebviewWindow) {
    let _ = window.minimize();
}
#[tauri::command]
fn win_toggle_maximize(window: WebviewWindow) -> bool {
    let max = window.is_maximized().unwrap_or(false);
    let _ = if max { window.unmaximize() } else { window.maximize() };
    !max
}
#[tauri::command]
fn win_close(window: WebviewWindow) {
    let _ = window.close();
}

// 자동 점검이 끝나면 화면이 결과를 넘긴다 (개발 폴더에서, 점검 중일 때만 받는다).
#[tauri::command]
fn smoke_report(app: AppHandle, shared: State<Shared>, report: String) {
    let (ok, dir) = {
        let inner = shared.lock();
        (inner.smoke && inner.dev, inner.data_dir.clone())
    };
    if ok {
        let _ = fs::write(dir.join("smoke-report.json"), report);
        quit(&app);
    }
}
// 점검용: 데스크톱 쪽에 실제로 저장된 값
#[tauri::command]
fn smoke_peek(shared: State<Shared>) -> Value {
    let inner = shared.lock();
    if !(inner.smoke && inner.dev) {
        return Value::Null;
    }
    json!({ "schedule": inner.schedule, "keepInTray": inner.prefs.keep_in_tray, "lang": inner.prefs.lang, "theme": inner.prefs.theme, "focusEnd": inner.focus_end })
}

fn main() {
    // 개발 폴더(target)에서 돌릴 때만 임시 폴더와 자동 점검을 쓸 수 있다. 설치본은 늘 진짜 폴더를 쓴다.
    let dev = std::env::current_exe().map(|p| p.components().any(|c| c.as_os_str() == "target")).unwrap_or(false);
    let env_dir = move |name: &str| std::env::var(name).ok().filter(|v| dev && !v.is_empty()).map(PathBuf::from);
    let override_dir = env_dir("LIFE_RPG_USERDATA");
    let smoke = dev && std::env::var("LIFE_RPG_SMOKE").as_deref() == Ok("1");

    let mut builder = tauri::Builder::default();
    if override_dir.is_none() {
        // 이미 켜져 있으면 새로 켜지 않고 그 창을 앞으로 가져온다.
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| show_window(app)));
    }
    builder
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            desktop_get, desktop_set, desktop_schedule, desktop_focus, desktop_test, desktop_backup_dir, desktop_backup,
            desktop_feedback, desktop_save_file, desktop_legacy, win_drag, win_minimize, win_toggle_maximize,
            win_close, smoke_report, smoke_peek, update_check, update_install
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let data_dir = match &override_dir {
                Some(dir) => dir.clone(),
                None => app.path().app_data_dir()?,
            };
            let legacy_dirs = match (env_dir("LIFE_RPG_LEGACY_DIR"), &override_dir) {
                (Some(dir), _) => vec![dir],
                (None, Some(_)) => vec![], // 임시 폴더로 시험할 때는 진짜 예전 기록을 읽지 않는다
                (None, None) => vec![data_dir.join("legacy"), app.path().config_dir()?.join("life-rpg")],
            };
            let mut inner = Inner {
                prefs: Prefs::default(), schedule: None, fired: HashSet::new(), quitting: false, focus_end: None,
                data_dir, legacy_dirs, dev, smoke,
            };
            load_prefs(&mut inner);
            apply_auto_launch(&handle, &inner);
            let (keep, lang) = (inner.prefs.keep_in_tray, inner.prefs.lang.clone());
            let web_dir = override_dir.as_ref().map(|d| d.join("webview"));
            app.manage(Shared(Mutex::new(inner)));

            let mut window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Life RPG")
                .inner_size(1280.0, 840.0)
                .min_inner_size(380.0, 560.0)
                .decorations(false) // 제목 줄은 화면의 상단 바가 대신한다
                .visible(!smoke)
                // 이 프로그램은 자기 화면 하나만 보여 준다: 다른 주소로의 이동을 막는다.
                .on_navigation(|url| url.host_str() == Some("tauri.localhost") || url.scheme() == "tauri");
            if let Some(dir) = web_dir {
                window = window.data_directory(dir);
            }
            if smoke {
                window = window.initialization_script(include_str!("../smoke.js"));
            }
            let window = window.build()?;
            // "닫아도 켜 두기"가 켜져 있으면 닫기 버튼은 창만 숨긴다. 끝내려면 구석 아이콘의 "끝내기".
            let (h, w) = (handle.clone(), window.clone());
            window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let shared = h.state::<Shared>();
                    let inner = shared.lock();
                    if inner.prefs.keep_in_tray && !inner.quitting && !inner.smoke {
                        api.prevent_close();
                        let _ = w.hide();
                    }
                }
            });
            apply_tray(&handle, keep, &lang, smoke);
            if !smoke {
                std::thread::spawn(move || loop {
                    std::thread::sleep(Duration::from_secs(20));
                    tick(&handle);
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start Life RPG");
}
