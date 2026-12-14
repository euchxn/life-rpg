// 이 기기의 화면 설정 (언어, 테마, 글자 크기, 소리 크기, 전투 장면). 기록과 따로 저장한다.
(function () {
  const KEY = 'life-rpg-ui';
  const THEMES = [
    { id: 'midnight', label: '한밤 (기본)' },
    { id: 'forest', label: '숲' },
    { id: 'ember', label: '모닥불' },
    { id: 'ocean', label: '바다' },
    { id: 'light', label: '밝게' },
  ];
  const FONTS = [{ id: 'normal', label: '보통', zoom: 1 }, { id: 'large', label: '크게', zoom: 1.12 }, { id: 'xlarge', label: '아주 크게', zoom: 1.25 }];
  const DEFAULTS = { lang: 'en', theme: 'midnight', font: 'normal', volume: 60, skipBattle: false, sideOpen: true, autoUpdate: true, guideDone: false };
  const OK = {
    lang: (v) => I18n.LANGS.some((l) => l.id === v),
    theme: (v) => THEMES.some((t) => t.id === v),
    font: (v) => FONTS.some((f) => f.id === v),
    volume: (v) => Number.isInteger(v) && v >= 0 && v <= 100,
    skipBattle: (v) => typeof v === 'boolean',
    autoUpdate: (v) => typeof v === 'boolean', // 새 버전이 나왔는지 알아서 확인 (설치한 프로그램만)
    guideDone: (v) => typeof v === 'boolean', // 처음 안내를 다 했거나 닫음
    sideOpen: (v) => typeof v === 'boolean', // 옆 메뉴를 펴 둘지 (넓은 화면에서만 쓴다)
  };
  let prefs = { ...DEFAULTS };
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    for (const k of Object.keys(DEFAULTS)) if (OK[k](raw[k])) prefs[k] = raw[k];
  } catch (e) { /* 읽지 못하면 기본값으로 */ }

  function apply() {
    const root = document.documentElement;
    I18n.setLang(prefs.lang);
    root.lang = prefs.lang;
    root.dataset.theme = prefs.theme;
    root.style.zoom = String(FONTS.find((f) => f.id === prefs.font).zoom);
  }
  function set(key, value) {
    if (!OK[key] || !OK[key](value)) return false;
    prefs[key] = value;
    try { window.localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* 저장하지 못해도 이번 실행에는 적용된다 */ }
    apply();
    return true;
  }
  apply();
  globalThis.Prefs = { THEMES, FONTS, get: () => ({ ...prefs }), set };
})();
