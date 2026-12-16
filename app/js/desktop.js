// 설치한 프로그램(Tauri)에서만: 화면과 데스크톱 기능 사이의 좁은 통로.
// 브라우저에서 열면 아무것도 하지 않는다. 화면은 아래에 적힌 것만 할 수 있다.
(function () {
  const tauri = window.__TAURI__;
  if (!tauri || !tauri.core || typeof tauri.core.invoke !== 'function') return;
  const call = (name, args) => tauri.core.invoke(name, args).catch(() => null);
  window.desktop = {
    // { autoLaunch, keepInTray, canAutoLaunch, lang, theme, backupDir, lastBackup, version }
    getPrefs: () => call('desktop_get'),
    // key: 'autoLaunch' | 'keepInTray' (true/false), 'lang' ('en' | 'ko'), 'theme' (테마 이름)
    setPref: (key, value) => call('desktop_set', { key, value }),
    // 알림 목록을 넘긴다 (Rules.reminders의 결과)
    setSchedule: (schedule) => { call('desktop_schedule', { schedule }); },
    // 집중 타이머가 끝나는 시각(ms). 멈추거나 그만두면 null
    setFocusEnd: (at) => { call('desktop_focus', { at }); },
    // 알림이 어떻게 뜨는지 한 번 보여 준다
    testNotification: () => call('desktop_test'),
    // 자동 백업 폴더: 'choose'(폴더 고르는 창을 연다) | 'clear'(끈다)
    backupDir: (action) => call('desktop_backup_dir', { action }),
    // 기록(JSON 글자)을 백업 폴더에 오늘 날짜 파일로 남긴다
    backup: (json) => call('desktop_backup', { json }),
    // 의견 보내기 페이지를 기본 브라우저로 연다 (주소는 정해져 있다)
    openFeedback: () => call('desktop_feedback'),
    // 내보내기: 저장 창을 열어 본인이 고른 곳에 쓴다
    saveFile: (name, text) => call('desktop_save_file', { name, textBody: text }),
    // 예전 버전의 기록 { state, ui } (없으면 둘 다 null)
    legacy: () => call('desktop_legacy'),
    // 새 버전이 있으면 { version }, 없거나 확인하지 못하면 null
    checkUpdate: () => call('update_check'),
    // 새 버전을 받아서 깔고 다시 켠다. 실패하면 false
    installUpdate: () => call('update_install'),
    // 창 제목 줄 노릇: 끌기, 최소화, 최대화, 닫기
    win: {
      drag: () => { call('win_drag'); },
      minimize: () => { call('win_minimize'); },
      toggleMaximize: () => call('win_toggle_maximize'),
      close: () => { call('win_close'); },
    },
  };
})();
