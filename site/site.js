// 랜딩페이지: 언어 바꾸기와, 첫 화면의 해 볼 수 있는 작은 판.
(function () {
  // ---------- 언어 ----------
  const nodes = [...document.querySelectorAll('[data-ko]')];
  nodes.forEach((n) => { n.dataset.en = n.textContent; });
  const button = document.getElementById('lang');
  let lang = 'en';
  try { lang = localStorage.getItem('life-rpg-site-lang') || ((navigator.language || '').startsWith('ko') ? 'ko' : 'en'); } catch (e) { /* 저장을 못 써도 된다 */ }
  const say = (en, ko) => (lang === 'ko' ? ko : en);
  function applyLang() {
    document.documentElement.lang = lang;
    nodes.forEach((n) => { if (!n.dataset.live) n.textContent = n.dataset[lang]; });
    button.textContent = lang === 'ko' ? 'English' : '한국어';
    document.title = say('Life RPG — level up by doing one small real thing', 'Life RPG — 현실의 작은 일 하나로 레벨 업');
    paint();
  }
  button.addEventListener('click', () => {
    lang = lang === 'ko' ? 'en' : 'ko';
    try { localStorage.setItem('life-rpg-site-lang', lang); } catch (e) { /* 괜찮다 */ }
    applyLang();
  });

  // ---------- 해 보기: 퀘스트 → 공격권 → 공격 ----------
  const QUESTS = [
    { en: 'Drink a glass of water', ko: '물 한 잔 마시기', metaEn: 'Body · 2 min', metaKo: '체력 · 2분' },
    { en: 'Do one big stretch', ko: '기지개 크게 한 번 켜기', metaEn: 'Body · 2 min', metaKo: '체력 · 2분' },
  ];
  const MAX = 80, DAMAGE = 44;
  const game = { quest: 0, tickets: 0, hp: MAX, log: ['Finish the quest to get an attack ticket.', '퀘스트를 끝내면 공격권이 생겨요.'] };
  const $ = (id) => document.getElementById(id);
  const live = ['quest-title', 'quest-meta', 'log', 'done'];
  live.forEach((id) => { $(id).dataset.live = '1'; });

  function paint() {
    const q = QUESTS[game.quest];
    const over = game.hp === 0;
    $('quest-title').textContent = q ? say(q.en, q.ko) : say('That is the whole loop', '이게 전부예요');
    $('quest-meta').textContent = q ? say(q.metaEn, q.metaKo) : say('The real thing remembers it for you.', '진짜 프로그램은 이걸 기억해 줘요.');
    $('done').textContent = q ? say('Done', '완료') : say('Again', '다시');
    $('done').hidden = !q && !over;
    $('quest').classList.toggle('cleared', !q);
    $('tickets').textContent = game.tickets;
    $('attack').disabled = game.tickets === 0 || over;
    $('hp').style.width = `${(game.hp / MAX) * 100}%`;
    $('hp-num').textContent = `HP ${game.hp} / ${MAX}`;
    $('foe-art').classList.toggle('gone', over);
    $('log').textContent = say(game.log[0], game.log[1]);
  }
  $('done').addEventListener('click', () => {
    if (!QUESTS[game.quest]) { Object.assign(game, { quest: 0, tickets: 0, hp: MAX, log: ['Finish the quest to get an attack ticket.', '퀘스트를 끝내면 공격권이 생겨요.'] }); paint(); return; }
    game.quest += 1;
    game.tickets += 1;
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
    game.log = game.hp === 0
      ? ['Defeated! +30 XP, +20 gold. Two small real things did that.', '처치! +30 XP, +20 골드. 현실의 작은 일 두 개로 해냈어요.']
      : [`You dealt ${DAMAGE} damage. One more quest should do it.`, `${DAMAGE} 피해를 입혔어요. 퀘스트 하나만 더 하면 돼요.`];
    paint();
  });

  if (window.Sprites) {
    $('hero-art').append(Sprites.heroEl(7, { tier: 0 }));
    $('foe-art').append(Sprites.el('slime', 7));
  }
  applyLang();
})();
