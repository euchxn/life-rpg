// 언어. 화면 글자는 한국어로 적혀 있고, 영어일 때는 사전(lang-en.js)에서 같은 글자를 찾아 바꾼다.
// 사전에 없는 글자(직접 적은 할 일, 이름 등)는 그대로 보인다.
(function () {
  const EN = typeof module !== 'undefined' ? require('./lang-en.js') : globalThis.LangEn;
  const LANGS = [{ id: 'en', label: 'English' }, { id: 'ko', label: '한국어' }];
  let lang = 'en';

  const has = (s) => Object.prototype.hasOwnProperty.call(EN, s);
  // 글자 하나를 지금 언어로. 사전에 없으면 그대로.
  const tr = (s) => (lang === 'en' && typeof s === 'string' && has(s) ? EN[s] : s);
  // 빈칸이 있는 글자: t('{0}개 남았어요', 3). 글자로 된 값은 그것도 사전에서 찾는다.
  // 영어 사전에서는 {0|quest|quests}처럼 적으면 0번 값이 1일 때 앞의 것을 쓴다.
  function t(key, ...args) {
    return tr(key).replace(/\{(\d)(?:\|([^|}]*)\|([^}]*))?\}/g, (m, i, one, many) => {
      const v = args[Number(i)];
      if (one !== undefined) return Number(v) === 1 ? one : many;
      return typeof v === 'string' ? tr(v) : String(v);
    });
  }
  function setLang(id) {
    if (!LANGS.some((l) => l.id === id)) return false;
    lang = id;
    return true;
  }

  const api = { LANGS, t, tr, setLang, lang: () => lang, has };
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.I18n = api;
})();
