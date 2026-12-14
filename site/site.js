// 랜딩페이지와 내려받기 페이지: 언어 바꾸기, 첫 화면의 해 볼 수 있는 판, 내려받기 시작.
(function () {
  const $ = (id) => document.getElementById(id);

  // ---------- 언어 ----------
  const nodes = [...document.querySelectorAll('[data-ko]')];
  nodes.forEach((n) => { n.dataset.en = n.textContent; });
  const TITLE_EN = document.title;
  const TITLE_KO = document.querySelector('main.dl') ? 'Life RPG 내려받기' : 'Life RPG — 현실의 작은 일 하나로 레벨 업';
  let lang = 'en';
  try { lang = localStorage.getItem('life-rpg-site-lang') || ((navigator.language || '').startsWith('ko') ? 'ko' : 'en'); } catch (e) { /* 저장을 못 써도 된다 */ }
  const say = (en, ko) => (lang === 'ko' ? ko : en);
  const painters = [];
  function applyLang() {
    document.documentElement.lang = lang;
    nodes.forEach((n) => { if (!n.dataset.live) n.textContent = n.dataset[lang]; });
    $('lang-label').textContent = lang === 'ko' ? 'English' : '한국어';
    document.title = say(TITLE_EN, TITLE_KO);
    painters.forEach((paint) => paint());
  }
  $('lang').addEventListener('click', () => {
    lang = lang === 'ko' ? 'en' : 'ko';
    try { localStorage.setItem('life-rpg-site-lang', lang); } catch (e) { /* 괜찮다 */ }
    applyLang();
  });

  // ---------- 그림 ----------
  const S = window.Sprites;
  const put = (id, node) => { if (S && $(id)) $(id).append(node); };
  if (S) {
    put('hero-art', S.heroEl(6, { tier: 0 }));
    put('foe-art', S.el('slime', 6));
    put('boss-art', S.el('boss', 3));
    put('closing-art', S.heroEl(5, { tier: 0 }));
    for (const name of ['slime', 'ghost', 'bat', 'dust', 'shroom', 'boss']) put('parade', S.el(name, name === 'boss' ? 5 : 4));
  }

  // ---------- 해 보기: 퀘스트 → 공격권 → 공격 ----------
  if ($('demo')) {
    const QUESTS = [
      { en: 'Drink a glass of water', ko: '물 한 잔 마시기', metaEn: 'Body · 2 min', metaKo: '체력 · 2분' },
      { en: 'Do one big stretch', ko: '기지개 크게 한 번 켜기', metaEn: 'Body · 2 min', metaKo: '체력 · 2분' },
    ];
    const MAX = 80, DAMAGE = 44;
    const START = { quest: 0, tickets: 0, gold: 0, hp: MAX, log: ['Finish the quest to get an attack ticket.', '퀘스트를 끝내면 공격권이 생겨요.'] };
    const game = { ...START };
    ['quest-title', 'quest-meta', 'log', 'done'].forEach((id) => { $(id).dataset.live = '1'; });
    const paint = () => {
      const q = QUESTS[game.quest];
      const over = game.hp === 0;
      $('quest-title').textContent = q ? say(q.en, q.ko) : say('That is the whole loop', '이게 전부예요');
      $('quest-meta').textContent = q ? say(q.metaEn, q.metaKo) : say('The real app remembers it for you.', '진짜 프로그램은 이걸 기억해 줘요.');
      $('done').textContent = q ? say('Done', '완료') : say('Again', '다시');
      $('done').hidden = !q && !over;
      $('quest').classList.toggle('cleared', !q);
      $('tickets').textContent = game.tickets;
      $('gold').textContent = game.gold;
      $('attack').disabled = game.tickets === 0 || over;
      $('hp').style.width = `${(game.hp / MAX) * 100}%`;
      $('hp-num').textContent = `HP ${game.hp} / ${MAX}`;
      $('foe-art').classList.toggle('gone', over);
      $('log').textContent = say(game.log[0], game.log[1]);
    };
    painters.push(paint);
    $('done').addEventListener('click', () => {
      if (!QUESTS[game.quest]) { Object.assign(game, START); paint(); return; }
      game.quest += 1;
      game.tickets += 1;
      game.gold += 5;
      game.log = ['+5 XP, +5 gold, +1 attack ticket. Now attack.', '+5 XP, +5 골드, 공격권 +1. 이제 공격해 보세요.'];
      paint();
    });
    $('attack').addEventListener('click', () => {
      if (game.tickets === 0 || game.hp === 0) return;
      game.tickets -= 1;
      game.hp = Math.max(0, game.hp - DAMAGE);
      for (const [id, cls] of [['foe-art', 'hit'], ['hero-art', 'swing']]) {
        const el = $(id);
        el.classList.remove(cls);
        void el.offsetWidth; // 같은 움직임을 다시 틀기 위해
        el.classList.add(cls);
      }
      if (game.hp === 0) game.gold += 20;
      game.log = game.hp === 0
        ? ['Defeated! +30 XP, +20 gold. Two small real things did that.', '처치! +30 XP, +20 골드. 현실의 작은 일 두 개로 해냈어요.']
        : [`You dealt ${DAMAGE} damage. One more quest should do it.`, `${DAMAGE} 피해를 입혔어요. 퀘스트 하나만 더 하면 돼요.`];
      paint();
    });
  }

  // ---------- 내려받기 페이지: 내려받기 버튼으로 왔으면 바로 시작 ----------
  const dl = document.querySelector('main.dl');
  if (dl && location.hash === '#start') {
    const set = (id, en, ko) => { const n = $(id); n.dataset.en = en; n.dataset.ko = ko; };
    set('dl-title', 'Your download is starting', '내려받기가 시작돼요');
    set('dl-sub', 'If nothing happens, use the Download button below.', '아무 일도 없으면 아래 내려받기 버튼을 눌러 주세요.');
    set('dl-link', 'Download again', '다시 내려받기');
    history.replaceState(null, '', location.pathname); // 새로 고침할 때 또 받지 않게
    setTimeout(() => { location.href = dl.dataset.installer; }, 800);
  }

  applyLang();
})();
