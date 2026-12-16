// 화면 그리기와 입력 처리
(function () {
  const app = document.getElementById('app');
  const overlayRoot = document.getElementById('overlay-root');
  const T = I18n.t; // 빈칸이 있는 글자
  const L = I18n.tr; // 글자 하나
  const STATS = QuestData.STATS.map((s) => ({ ...s, label: L(s.label) }));
  const statOf = (id) => STATS.find((s) => s.id === id);
  const DIFF_LABEL = [L('2분'), L('10분'), L('30분'), L('1시간')];
  const WEEKDAYS = [L('월'), L('화'), L('수'), L('목'), L('금'), L('토'), L('일')];

  // 브라우저가 저장소를 막아 둔 경우(사생활 보호 모드 등)에도 앱은 열리게 한다.
  let store;
  let storeBlocked = false;
  try {
    store = window.localStorage;
    store.getItem(Storage_.KEY);
  } catch (e) {
    const mem = new Map();
    store = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    };
    storeBlocked = true;
  }
  const boot = Storage_.read(store);
  let state = boot.state;
  // 저장된 기록을 읽지 못한 경우: 덮어쓰지 않고 먼저 사용자에게 알린다.
  let recovery = boot.status === 'corrupt' || boot.status === 'newer' ? boot : null;
  let tab = 'home';
  let sidePeek = false; // 접어 둔 옆 메뉴에 마우스를 올려 잠깐 열린 상태
  let notices = [];
  let toastTimer = null;
  let customOpen = false;
  let todoOpen = false;
  let routineOpen = false;
  let journalDraft = null; // 쓰는 중인 일기 (화면이 다시 그려져도 남도록)
  let lastStat = 'life';
  let lastMinutes = 10;
  let logDay = null; // 기록 탭에서 골라 본 날
  let renaming = false; // 프로필에서 이름을 고치는 중
  let reviewWeek = null; // 기록 탭에서 보고 있는 주 (월요일 날짜, null이면 이번 주)

  // ---------- 도우미 ----------
  // 문자열 자식은 항상 텍스트 노드로 들어간다 (innerHTML을 쓰지 않는다).
  // 글자는 지금 언어로 바꿔서 넣는다 (퀘스트·장비·몬스터 이름처럼 자료에서 온 글자도 여기서 바뀐다).
  const TEXT_ATTRS = ['aria-label', 'title', 'placeholder'];
  function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'style') node.style.cssText = v;
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, TEXT_ATTRS.includes(k) ? L(v) : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === false || kid === null || kid === undefined) continue;
      node.append(kid instanceof Node ? kid : document.createTextNode(L(String(kid))));
    }
    return node;
  }

  const levelNow = () => Rules.levelInfo(state.totalXp).level;
  // 캐릭터의 지금 모습: 갑옷을 입었으면 갑옷 색, 아니면 레벨 등급의 옷. 직업이 있으면 모자.
  function heroLook() {
    const armor = ItemData.byId(state.equipped.armor);
    const weapon = ItemData.byId(state.equipped.weapon);
    return {
      colors: armor ? armor.colors : Sprites.heroTier(levelNow()).colors,
      hat: state.job ? 'hat-' + state.job : null,
      weapon: weapon ? weapon.colors : null,
    };
  }
  const itemIcon = (item, scale) =>
    Sprites.el(ItemData.SLOTS.find((x) => x.id === item.slot).icon, scale, { colors: item.colors });
  const questXp = (q) => Math.round((Rules.XP_BY_DIFF[q.diff] * (100 + Rules.bonuses(state, q).xpPct)) / 100);
  const questGold = (q) => Math.round((Rules.XP_BY_DIFF[q.diff] * (100 + Rules.bonuses(state, q).goldPct)) / 100);
  const reward = (q) => h('span', { class: 'reward' },
    h('span', { class: 'r-xp' }, `+${questXp(q)} XP`), h('span', { class: 'r-gold' }, `+${questGold(q)} G`));
  // 걸리는 시간 표시: 직접 적은 분이 있으면 그것을, 없으면 크기별 기본값을 쓴다
  const timeLabel = (q) => {
    if (!Number.isInteger(q.minutes)) return DIFF_LABEL[q.diff];
    const hours = Math.floor(q.minutes / 60);
    const rest = q.minutes % 60;
    return hours === 0 ? T('{0}분', rest) : rest === 0 ? T('{0}시간', hours) : T('{0}시간 {1}분', hours, rest);
  };
  const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const english = () => I18n.lang() === 'en';
  const dateLabel = (key) => {
    const d = new Date(key + 'T00:00:00Z');
    const weekday = WEEKDAYS[(d.getUTCDay() + 6) % 7];
    return english()
      ? `${weekday}, ${EN_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
      : `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${weekday}요일`;
  };
  // 받침에 따라 을/를을 고른다 (영어에서는 붙이지 않는다)
  const particle = (word) => {
    if (english()) return '';
    const code = word.charCodeAt(word.length - 1) - 0xac00;
    return code >= 0 && code <= 11171 && code % 28 === 0 ? '를' : '을';
  };
  const eul = (word) => L(word) + particle(word);
  // 화면 맨 위의 제목 줄
  const pageHead = (title, sub, chip) => h('div', { class: 'page-head' },
    h('div', null, h('h1', null, title), sub && h('p', null, sub)), chip || null);
  const coin = (scale) => Sprites.el('coin', scale || 2);

  // 설치한 프로그램에서만 있는 기능 (알림, 자동 실행, 구석에 남기). 브라우저에서는 null.
  const desktop = typeof window.desktop === 'object' && window.desktop ? window.desktop : null;
  let desktopPrefs = null;
  // 새 버전: 확인은 알아서(끌 수 있다), 받아서 까는 것은 버튼을 눌렀을 때만
  let update = null; // { version }
  let updateBusy = false;
  function checkUpdate(loud) {
    if (!desktop || !desktop.checkUpdate) return;
    desktop.checkUpdate().then((found) => {
      update = found && typeof found.version === 'string' ? found : null;
      if (loud) toast(update ? T('새 버전 {0}이 나왔어요', update.version) : L('지금이 가장 새 버전이에요'));
      if (state) render();
    });
  }
  function installUpdate() {
    if (updateBusy || !update) return;
    updateBusy = true;
    render();
    desktop.installUpdate().then((ok) => {
      updateBusy = false; // 잘 되면 프로그램이 다시 켜져서 여기까지 오지 않는다
      if (!ok) toast(L('업데이트하지 못했어요. 나중에 다시 해 주세요'));
      render();
    });
  }
  const updateButton = (key) => h('button', { class: 'btn fit', 'data-k': key, disabled: updateBusy, onclick: installUpdate },
    updateBusy ? L('받는 중…') : L('업데이트'));
  const updateNotice = () => update && h('div', { class: 'notice rest', role: 'status' },
    h('span', { class: 'grow' }, T('새 버전 {0}이 나왔어요. 기록은 그대로 두고 프로그램만 바뀌어요.', update.version)), updateButton('update-now'));

  // ---------- 처음 안내: 해 보면 저절로 체크되고, 다 하면 사라진다 ----------
  function guideCard() {
    if (Prefs.get().guideDone) return null;
    const f = Rules.fieldInfo(state);
    const steps = [
      { done: state.today.quests.some((q) => q.done) || Object.values(state.history).some((n) => n > 0), label: L('퀘스트 하나 끝내기'), note: L('현실에서 하고 와서 "완료"를 눌러요. 2분짜리도 좋아요.'), to: 'today' },
      { done: state.kills > 0 || f.hp < f.max, label: L('공격권으로 몬스터 공격하기'), note: L('퀘스트를 끝낼 때마다 공격권이 하나 생겨요.'), to: 'battle' },
      { done: state.today.planned, label: L('오늘 할 일 직접 적어 보기'), note: L('내가 적은 할 일도 퀘스트가 돼요. 적지 않고 시작해도 괜찮아요.'), to: 'today' },
    ];
    if (steps.every((x) => x.done)) { Prefs.set('guideDone', true); return null; }
    return h('section', { class: 'panel guide', 'data-k': 'guide' },
      h('div', { class: 'card-head' },
        h('h2', null, L('처음이라면 이것부터')),
        h('button', { class: 'mini', 'data-k': 'guide-close', onclick: () => { Prefs.set('guideDone', true); render(); } }, L('안내 닫기'))),
      steps.map((x, i) => h('button', { class: 'guide-step' + (x.done ? ' done' : ''), 'data-k': 'guide-' + i, onclick: () => goTab(x.to) },
        h('i', { 'aria-hidden': 'true' }, x.done ? '✓' : String(i + 1)),
        h('span', { class: 'grow' }, h('b', null, x.label), h('small', null, x.note)))));
  }

  // 창이 안 보일 때도 제시간에 알리도록 끝나는 시각을 데스크톱 쪽에 맡긴다
  let sentFocusEnd = null;
  function syncFocus() {
    const f = Rules.focusInfo(state, new Date());
    const end = f && f.running ? state.focus.endsAt : null;
    if (end === sentFocusEnd) return;
    sentFocusEnd = end;
    desktop.setFocusEnd(end);
  }

  let lastBackupAt = 0;
  let lastBackupDay = null;
  function syncDesktop() {
    if (!desktop || !state || !state.today) return;
    desktop.setSchedule(Rules.reminders(state));
    syncFocus();
    // 자동 백업: 폴더를 정해 두었으면 10분에 한 번, 그리고 날이 바뀔 때 파일로 남긴다
    const due = Date.now() - lastBackupAt > 10 * 60 * 1000 || lastBackupDay !== state.today.dayKey;
    if (desktopPrefs && desktopPrefs.backupDir && due) backupNow(false);
  }
  function backupNow(loud) {
    lastBackupAt = Date.now();
    lastBackupDay = state.today.dayKey;
    desktop.backup(JSON.stringify(state, null, 2)).then((r) => {
      if (r && r.ok) { desktopPrefs = { ...desktopPrefs, lastBackup: r.at }; if (loud) { toast(L('백업했어요')); render(); } }
      else if (loud) toast(L('백업하지 못했어요. 폴더를 다시 골라 주세요'));
    });
  }
  function saveOnly() {
    try {
      Storage_.save(store, state);
    } catch (e) {
      toast(L('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요'));
    }
    syncDesktop();
  }
  function commit() {
    saveOnly();
    render();
  }

  function toast(message) {
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    clearTimeout(toastTimer);
    const node = h('div', { class: 'toast', role: 'status' }, message);
    document.body.append(node);
    toastTimer = setTimeout(() => node.remove(), 2400);
  }

  // ---------- 떠 있는 창 (확인, 전투, 레벨 업) ----------
  let returnFocus = null;
  let overlaySkip = null; // 전투처럼 "건너뛰기"가 닫기를 대신하는 경우
  function closeOverlay() {
    overlaySkip = null;
    overlayRoot.replaceChildren();
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }
  document.addEventListener('keydown', (e) => {
    if (overlayRoot.firstChild === null) return;
    if (e.key === 'Escape' || (overlaySkip && (e.key === 'Enter' || e.key === ' ') && !overlayRoot.contains(document.activeElement))) {
      e.preventDefault();
      if (overlaySkip) overlaySkip();
      else closeOverlay();
      return;
    }
    if (e.key === 'Tab') {
      const items = [...overlayRoot.querySelectorAll('button')];
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!overlayRoot.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  });

  function confirmBox(message, yesLabel, onYes) {
    returnFocus = document.activeElement;
    const cancel = h('button', { class: 'btn ghost', onclick: closeOverlay }, L('취소'));
    overlayRoot.replaceChildren(
      h('div', { class: 'scrim' },
        h('div', { class: 'panel modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': message },
          h('p', null, message),
          h('div', { class: 'row' },
            cancel,
            h('button', { class: 'btn', onclick: () => { closeOverlay(); onYes(); } }, yesLabel))))
    );
    cancel.focus();
  }

  // 전투 장면을 보여 주고, 끝나면 after()를 부른다. 눌러서 건너뛸 수 있다.
  function battle(opts, after) {
    const canvas = h('canvas', { class: 'battle', width: '640', height: '300', role: 'img', 'aria-label': T('{0} 전투', opts.name) });
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      closeOverlay();
      after();
    };
    overlayRoot.replaceChildren(
      h('div', { class: 'scrim', onclick: () => overlaySkip && overlaySkip() },
        h('div', { class: 'battle-frame' },
          h('div', { class: 'battle-head' }, h('b', null, opts.name), h('span', { class: 'label' }, 'BATTLE')),
          canvas,
          h('p', { class: 'battle-hint' }, L('누르면 건너뛰어요'))))
    );
    overlaySkip = Scene.playBattle(canvas, { ...opts, look: heroLook() }, end);
  }

  // 전투 뒤에 이어지는 창들(전리품 → 전직 → 레벨 업)을 차례로 보여 준다.
  function runQueue(steps) {
    const next = () => {
      const step = steps.shift();
      if (step) step(next);
    };
    next();
  }

  function showLoot(item, next) {
    const rarity = ItemData.RARITY[item.rarity];
    const slot = ItemData.SLOTS.find((x) => x.id === item.slot);
    const done = () => { closeOverlay(); next(); };
    Sfx.play('buy');
    const equipBtn = h('button', {
      class: 'btn',
      onclick: () => { Rules.equip(state, item.id); commit(); done(); },
    }, L('장착하기'));
    overlayRoot.replaceChildren(
      h('div', { class: 'scrim' },
        h('div', { class: 'panel modal loot', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('전리품: {0}', item.name) },
          h('h1', null, L('전리품!')),
          h('div', { class: 'loot-icon', style: `border-color:${rarity.color}` }, itemIcon(item, 8)),
          h('p', { class: 'loot-name', style: `color:${rarity.color}` }, item.name),
          h('p', { class: 'muted' }, `${L(rarity.label)} ${L(slot.label)} · ${ItemData.bonusText(item)}`),
          h('div', { class: 'row' },
            h('button', { class: 'btn ghost', onclick: done }, L('나중에')),
            equipBtn)))
    );
    overlaySkip = done;
    equipBtn.focus();
  }

  function showJob(stat, next) {
    const done = () => { closeOverlay(); next(); };
    Sfx.play('levelup');
    const ok = h('button', { class: 'btn', onclick: done }, L('좋아'));
    overlayRoot.replaceChildren(
      h('div', { class: 'scrim' },
        h('div', { class: 'panel modal loot', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('전직: {0}', QuestData.JOBS[stat]) },
          h('h1', null, L('전직!')),
          h('div', { class: 'loot-icon' }, Sprites.heroEl(8, heroLook())),
          h('p', { class: 'loot-name' }, QuestData.JOBS[stat]),
          h('p', { class: 'muted' }, T('{0} 가장 많이 키웠어요. {1} 퀘스트의 EXP가 {2}% 늘어요.', eul(statOf(stat).label), statOf(stat).label, Rules.JOB_XP_PCT)),
          ok))
    );
    overlaySkip = done;
    ok.focus();
  }

  function showLevelUp(levelBefore) {
    const level = levelNow();
    const promoted = Sprites.heroTier(level) !== Sprites.heroTier(levelBefore);
    Sfx.play('levelup');
    const node = h('div', { class: 'scrim', onclick: closeOverlay },
      h('div', { class: 'levelup', role: 'status' },
        Sprites.heroEl(10, heroLook()),
        h('h1', null, 'LEVEL UP!'),
        h('p', null, `Lv.${level} ${Rules.title(state)}`),
        promoted && h('p', { class: 'promoted' }, T('새 칭호를 얻었어요: {0}', Rules.title(state))),
        h('small', null, L('화면을 누르면 닫혀요'))));
    overlayRoot.replaceChildren(node);
    setTimeout(() => { if (node.isConnected) closeOverlay(); }, promoted ? 3200 : 2000);
  }

  // 전투가 끝난 뒤: 전리품, 전직, 레벨 업 순서로
  function afterBattle(r, levelBefore) {
    const steps = [];
    if (r.drop) steps.push((next) => showLoot(r.drop, next));
    if (r.jobChange) steps.push((next) => showJob(r.jobChange, next));
    if (levelNow() > levelBefore) steps.push(() => showLevelUp(levelBefore));
    runQueue(steps);
  }

  function beginDay() {
    const r = Rules.startDay(state, new Date(), Math.random);
    if (!r.newDay) return false;
    notices = [];
    journalDraft = null;
    logDay = null;
    reviewWeek = null;
    if (r.tierChange === 1) notices.push(L('추천 퀘스트가 한 단계 어려워졌어요'));
    if (r.tierChange === -1) notices.push(L('이번 주는 가볍게 가요'));
    if (r.comeback) notices.push(T('돌아왔네요! 오늘 첫 처치에 복귀 보너스 +{0} EXP', Rules.COMEBACK_BONUS));
    return true;
  }

  // ---------- 첫 실행 ----------
  function renderIntro() {
    const name = h('input', { type: 'text', maxlength: '12', placeholder: L('예: 용사'), autocomplete: 'off' });
    const goal = h('input', { type: 'text', maxlength: '60', placeholder: L('예: 아르바이트 시작하기'), autocomplete: 'off' });
    const start = (e) => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) { toast(L('이름을 적어 주세요')); name.focus(); return; }
      state = Rules.newState(n, goal.value.trim(), new Date());
      beginDay();
      Sfx.play('coin');
      commit();
    };
    app.replaceChildren(
      ...[winBar()].filter(Boolean), // 브라우저에서는 창 버튼 줄이 없다
      h('form', { class: 'intro', onsubmit: start },
        h('select', { class: 'intro-lang', 'aria-label': 'Language / 언어', 'data-k': 'intro-lang', onchange: (e) => setLanguage(e.target.value) },
          I18n.LANGS.map((l) => h('option', { value: l.id, selected: l.id === I18n.lang() }, l.label))),
        h('div', { class: 'intro-art' },
          Sprites.el('hero', 8),
          Sprites.el('slime', 6, { flip: true })),
        h('h1', null, 'Life ', h('em', null, 'RPG')),
        h('p', null, L('레벨 1에서 시작해요. 퀘스트를 끝낼 때마다 공격권을 받아 몬스터와 싸워요. 첫 퀘스트는 2분이면 돼요.')),
        h('ol', { class: 'intro-steps' },
          h('li', null, L('현실에서 퀘스트를 해요')),
          h('li', null, L('공격권을 받아요')),
          h('li', null, L('몬스터와 싸워요'))),
        h('label', { class: 'field' }, h('span', null, L('캐릭터 이름')), name),
        h('label', { class: 'field' }, h('span', null, L('3개월 뒤 되고 싶은 모습 (나중에 적어도 돼요)')), goal),
        h('button', { class: 'btn', type: 'submit' }, L('모험 시작')))
    );
  }

  // ---------- 기록을 읽지 못했을 때 ----------
  function downloadText(text, filename) {
    if (desktop && desktop.saveFile) {
      desktop.saveFile(filename, text).then((ok) => { if (ok) toast(L('저장했어요')); });
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderRecovery() {
    const newer = recovery.status === 'newer';
    app.replaceChildren(
      ...[winBar()].filter(Boolean), // 브라우저에서는 창 버튼 줄이 없다
      h('div', { class: 'intro stack' },
        h('h1', null, 'Life ', h('em', null, 'RPG')),
        h('p', null, newer
          ? L('저장된 기록이 더 새 버전의 Life RPG에서 만들어졌어요. 최신 버전으로 열면 그대로 이어서 쓸 수 있어요.')
          : L('저장된 기록을 읽지 못했어요. 기록은 지워지지 않았고, 아래에서 파일로 내려받아 둘 수 있어요.')),
        h('button', { class: 'btn', onclick: () => downloadText(recovery.raw, 'life-rpg-backup.json') }, L('기록을 파일로 내려받기')),
        h('button', {
          class: 'btn ghost',
          onclick: () => confirmBox(L('저장된 기록을 지우고 새로 시작할까요? 되돌릴 수 없어요.'), L('새로 시작'), () => {
            store.removeItem(Storage_.KEY);
            recovery = null;
            render();
          }),
        }, L('새로 시작하기')))
    );
  }

  // ---------- 플레이어 카드 · 능력치 ----------
  function heroCard() {
    const lv = Rules.levelInfo(state.totalXp);
    return h('button', {
      class: 'panel hero player' + (tab === 'profile' ? ' on' : ''), 'data-k': 'tprofile',
      'aria-label': T('내 프로필 보기: {0}, 레벨 {1}', state.name, lv.level), 'aria-current': tab === 'profile' ? 'page' : null,
      onclick: () => goTab('profile'),
    },
      h('div', { class: 'hero-top' },
        h('div', { class: 'portrait' }, Sprites.heroEl(2, heroLook())),
        h('div', { class: 'hero-id' },
          h('div', { class: 'hero-name' }, state.name),
          h('div', { class: 'hero-title' }, `LV.${String(lv.level).padStart(2, '0')} · ${Rules.title(state)}`))),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': lv.needed, 'aria-valuenow': lv.into, 'aria-label': L('경험치') },
        h('i', { style: `width:${(lv.into / lv.needed) * 100}%` })),
      h('div', { class: 'bar-label' }, h('span', null, `${lv.into} / ${lv.needed} XP`)));
  }

  function statsCard() {
    return h('section', { class: 'panel' },
      h('div', { class: 'card-head' }, h('h2', null, L('능력치')), h('span', { class: 'label' }, L('퀘스트 5개마다 +1'))),
      h('div', { class: 'stats' }, STATS.map((s) => {
        const pts = state.statPoints[s.id];
        return h('div', { class: `stat stat-${s.id}`, title: T('{0}: 퀘스트 5개마다 1 올라요', s.label) },
          h('span', null, s.label),
          h('b', null, Rules.statValue(pts)),
          h('div', { class: 'stat-pips' }, [0, 1, 2, 3, 4].map((i) => h('i', { class: i < pts % 5 ? 'on' : '' }))));
      })));
  }

  // ---------- 오늘 ----------
  function weekCard() {
    const today = state.today.dayKey;
    const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; // 월 = 0
    const monday = Rules.addDays(today, -dow);
    const first = Object.keys(state.history).sort()[0] || today;
    let active = 0;
    const cells = WEEKDAYS.map((label, i) => {
      const key = Rules.addDays(monday, i);
      const count = state.history[key] || 0;
      if (count > 0) active += 1;
      let st = 'future';
      if (count > 0) st = 'done';
      else if (key === today) st = '';
      else if (key < today && key >= first) st = 'rest';
      const mark = count > 0 ? '✓' : st === 'rest' ? '·' : '';
      const say = count > 0 ? T('{0}개', count) : st === 'rest' ? L('휴식') : key === today ? L('오늘') : '';
      return h('div', { class: `wd ${st}` + (key === today ? ' today' : ''), title: T('{0}요일 {1}', label, say).trim() },
        h('i', null, mark), h('span', null, label));
    });
    const streak = Rules.currentStreak(state);
    return h('section', { class: 'panel' },
      h('div', { class: 'card-head' }, h('h2', null, L('한 일 있는 날')), h('span', { class: 'label' }, 'THIS WEEK')),
      h('div', { class: 'week-num' }, active, h('small', null, T('/ 7일{0}', streak > 1 ? T(' · {0}일 연속', streak) : ''))),
      h('div', { class: 'week' }, cells),
      h('div', { class: 'week-foot' },
        h('span', { class: 'mon' }, Sprites.el('sword', 2)),
        h('span', { class: 'grow' },
          h('span', { class: 'quest-title' }, T('공격권 {0}개', state.tickets)),
          h('span', { class: 'quest-meta' }, L('퀘스트로 획득'))),
        h('button', { class: 'btn ghost', onclick: () => goTab('battle') }, L('전투 가기 →'))));
  }

  function onToggleQuest(q) {
    const wasDone = q.done;
    const levelBefore = levelNow();
    const r = Rules.toggleQuest(state, q.id);
    if (!r.ok) { toast(r.reason || L('지금은 바꿀 수 없어요')); return; }
    commit();
    if (wasDone) {
      Sfx.play('undo');
      toast(L('되돌렸어요'));
      return;
    }
    Sfx.play('coin');
    toast(T('+{0} XP · +{1} G · 공격권 +1', r.xp + r.bonus, r.gold) + (r.statUp ? T(' · {0} 상승!', statOf(r.statUp).label) : ''));
    returnFocus = document.activeElement;
    afterBattle(r, levelBefore);
  }

  // ---------- 작게 쪼개기 ----------
  // 지금 쪼개는 중인 퀘스트: { id, at: 'row' | 'banner' }
  let splitting = null;
  function openSplit(q, where) {
    splitting = { id: q.id, at: where };
    Sfx.play('tap');
    render();
    const input = app.querySelector('[data-k="split-title"]');
    if (input) { input.focus(); input.select(); }
  }
  const isSplitting = (q, where) => splitting !== null && splitting.id === q.id && splitting.at === where && Rules.canShrink(q);
  const splitButton = (q, where, cls) => Rules.canShrink(q) && !isSplitting(q, where) && h('button', {
    class: cls, 'data-k': `split-${where}-${q.id}`, 'aria-label': T('{0} 작게 쪼개기', q.title), onclick: () => openSplit(q, where),
  }, L('작게 쪼개기'));
  function splitForm(q) {
    const ready = Rules.smallTitle(q);
    const ideas = ready ? [ready] : QuestData.FIRST_STEPS;
    const input = h('input', {
      type: 'text', maxlength: '40', autocomplete: 'off', value: ready ? L(ready) : '',
      placeholder: L('예: 책상 위 컵만 치우기'), 'aria-label': L('2분짜리 첫 조각'), 'data-k': 'split-title',
    });
    const apply = (start) => {
      // 준비된 문구를 그대로 쓰면 원래 글자로 저장한다 (언어를 바꿔도 번역되도록)
      const title = ideas.find((x) => L(x) === input.value.trim()) || input.value;
      if (!Rules.shrinkQuest(state, q.id, title)) { toast(L('2분 안에 할 수 있는 것을 1~40자로 적어 주세요')); input.focus(); return; }
      splitting = null;
      Sfx.play('tap');
      if (start) startFocus(q);
      else commit();
    };
    return h('form', { class: 'split', novalidate: true, onsubmit: (e) => { e.preventDefault(); apply(true); } },
      h('p', null, h('b', null, L('2분만 한다면?')), ' ', h('span', { class: 'muted' }, L('작게 끝내도 공격권은 똑같이 1개예요.'))),
      input,
      !ready && h('div', { class: 'seg' }, ideas.map((x) =>
        h('button', { class: 'seg-btn', type: 'button', onclick: () => { input.value = L(x); input.focus(); } }, x))),
      h('div', { class: 'split-actions' },
        h('button', { class: 'btn', type: 'submit', 'data-k': 'split-go' }, L('쪼개고 바로 시작')),
        h('button', { class: 'btn ghost', type: 'button', 'data-k': 'split-only', onclick: () => apply(false) }, L('쪼개기만')),
        h('button', { class: 'mini', type: 'button', onclick: () => { splitting = null; render(); } }, L('취소'))));
  }
  const restoreButton = (q) => q.from && !q.done && h('button', {
    class: 'mini', 'data-k': 'restore-' + q.id, 'aria-label': T('{0} 원래 크기로 되돌리기', q.title),
    onclick: () => { Rules.restoreQuest(state, q.id); Sfx.play('undo'); commit(); },
  }, L('원래대로'));

  // ---------- 집중 타이머 ----------
  const focusNow = () => Rules.focusInfo(state, new Date());
  const clock = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  function startFocus(q) {
    const begin = () => {
      Rules.startFocus(state, q.id, new Date());
      Sfx.play('tap');
      commit();
      window.scrollTo(0, 0);
    };
    const now = focusNow();
    if (now && !now.over && now.quest.id !== q.id) confirmBox(T('"{0}" 타이머를 끝내고 이걸 시작할까요?', now.quest.title), L('시작'), begin);
    else begin();
  }
  const focusButton = (q, cls, key) => {
    const now = focusNow();
    return !q.done && !(now && now.quest.id === q.id) && h('button', {
      class: cls, 'data-k': key + q.id, 'aria-label': T('{0} 타이머 시작', q.title), onclick: () => startFocus(q),
    }, L('시작'));
  };
  // 타이머가 있으면 맨 위 추천 자리를 대신한다
  function focusPanel() {
    const now = focusNow();
    const f = Rules.fieldInfo(state);
    const canvas = h('canvas', { class: 'battle', width: '640', height: '190', 'aria-hidden': 'true' });
    const look = heroLook();
    Scene.mountWalk(canvas, () => {
      const t = focusNow();
      return t && { look, sprite: f.sprite, colors: f.colors, theme: f.theme, progress: 1 - t.left / t.total, walking: t.running };
    });
    const act = (fn) => () => { fn(); Sfx.play('tap'); commit(); };
    return h('section', { class: 'banner focus' + (now.over ? ' over' : '') },
      canvas,
      h('div', { class: 'focus-body' },
        h('div', { class: 'grow' },
          h('span', { class: 'tag-pill' }, now.over ? L('시간 끝') : now.running ? L('집중하는 중') : L('잠깐 멈춤')),
          h('h2', null, now.quest.title, now.quest.from && h('small', { class: 'focus-from' }, T(' · 원래: {0}', now.quest.from.title))),
          h('p', null, now.over ? L('했다면 완료를 누르세요. 다 못 했어도 괜찮아요.')  : now.running ? L('몬스터에게 가는 중이에요. 중간에 그만둬도 잃는 건 없어요.') : L('멈춰 있어요. 준비되면 이어서 하면 돼요.'))),
        h('div', { class: 'focus-time', role: 'timer', 'data-focus-left': '' }, clock(now.left))),
      h('div', { class: 'banner-actions' },
        h('button', { class: 'btn', 'data-k': 'focus-done', onclick: () => onToggleQuest(now.quest) }, L('완료 →')),
        now.over
          ? h('button', { class: 'btn ghost', 'data-k': 'focus-more', onclick: act(() => Rules.extendFocus(state, 5, new Date())) }, L('5분 더'))
          : now.running
            ? h('button', { class: 'btn ghost', 'data-k': 'focus-hold', onclick: act(() => Rules.pauseFocus(state, new Date())) }, L('잠깐 멈추기'))
            : h('button', { class: 'btn ghost', 'data-k': 'focus-hold', onclick: act(() => Rules.resumeFocus(state, new Date())) }, L('이어서 하기')),
        h('button', { class: 'btn ghost', 'data-k': 'focus-stop', onclick: act(() => Rules.stopFocus(state)) }, L('그만하기')),
        reward(now.quest)));
  }
  // 다른 화면에 있을 때 상단 바에 남은 시간을 보여 준다
  function focusChip() {
    const now = focusNow();
    return now && tab !== 'home' && tab !== 'today' && h('button', {
      class: 'chip focus-chip', 'data-k': 'focus-chip', 'aria-label': T('집중 타이머 보기: {0}', now.quest.title), onclick: () => goTab('home'),
    }, h('span', { 'data-focus-left': '' }, clock(now.left)));
  }
  const typing = () => {
    const el = document.activeElement;
    return !!el && app.contains(el) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
  };
  let focusRunning = false;
  let focusEnded = false; // 끝났는데 아직 화면에 그리지 못했다
  setInterval(() => {
    const now = state && state.focus ? focusNow() : null;
    if (now) document.querySelectorAll('[data-focus-left]').forEach((n) => { n.textContent = clock(now.left); });
    if (focusRunning && now && now.over) {
      Sfx.play('victory');
      toast(L('시간이 다 됐어요'));
      focusEnded = true;
    }
    // 글자를 적는 중이면 다 적을 때까지 기다렸다 그린다 (적던 것이 사라지지 않게)
    if (focusEnded && !typing()) { focusEnded = false; render(); }
    focusRunning = !!(now && now.running);
  }, 250);

  function questRow(q) {
    const s = statOf(q.stat);
    return h('div', { class: 'quest' + (q.done ? ' done' : '') },
      h('button', { class: 'quest-main', 'data-k': 'q' + q.id, 'aria-pressed': String(q.done), onclick: () => onToggleQuest(q) },
        h('span', { class: `mon stat-${s.id}`, 'aria-hidden': 'true' }, s.label[0]),
        h('span', { class: 'quest-body' },
          h('span', { class: 'quest-title' }, q.title),
          h('span', { class: 'quest-meta' },
            h('span', { class: `tag stat-${s.id}` }, s.label),
            timeLabel(q),
            q.from && T(' · 원래: {0}', q.from.title))),
        reward(q),
        h('span', { class: 'pill' }, q.done ? L('완료함') : L('완료'))),
      !q.done && h('div', { class: 'quest-acts' },
        focusButton(q, 'mini go', 'start-'),
        splitButton(q, 'row', 'mini'),
        restoreButton(q),
        q.kind === 'pick' && !q.rerolled && !q.from && h('button', {
          class: 'mini',
          'aria-label': T('{0} 다른 퀘스트로 바꾸기', q.title),
          onclick: () => {
            if (Rules.rerollQuest(state, q.id, Math.random)) { Sfx.play('tap'); commit(); }
            else toast(L('바꿀 수 있는 퀘스트가 없어요'));
          },
        }, L('바꾸기')),
        q.kind === 'todo' && h('button', {
          class: 'mini',
          'aria-label': T('{0} 지우기', q.title),
          onclick: () => { Rules.removeTodo(state, q.id); commit(); },
        }, L('지우기'))),
      isSplitting(q, 'row') && splitForm(q));
  }

  // 이름 + 스탯 + 걸리는 시간(분, 직접 입력)을 적는 줄. key는 다시 그린 뒤 입력 칸으로 돌아가기 위한 표시.
  function questForm(key, placeholder, submitLabel, onAdd) {
    const title = h('input', { type: 'text', maxlength: '40', placeholder, 'aria-label': L('이름'), autocomplete: 'off', 'data-k': key });
    const stat = h('select', { 'aria-label': L('스탯') }, STATS.map((s) => h('option', { value: s.id, selected: s.id === lastStat }, s.label)));
    const minutes = h('input', {
      type: 'number', min: '1', max: String(Rules.MAX_MINUTES), step: '1', value: String(lastMinutes),
      'aria-label': L('걸리는 시간 (분)'), inputmode: 'numeric', 'data-k': key + '-min',
    });
    return h('form', {
      class: 'stack',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const m = Number(minutes.value);
        if (!Number.isInteger(m) || m < 1 || m > Rules.MAX_MINUTES) {
          toast(T('시간은 1~{0}분 사이로 적어 주세요', Rules.MAX_MINUTES));
          minutes.focus();
          return;
        }
        lastStat = stat.value;
        lastMinutes = m;
        onAdd(title.value, stat.value, Rules.diffForMinutes(m), m);
      },
    },
    title,
    h('div', { class: 'row' },
      stat,
      h('label', { class: 'unit' }, minutes, h('span', null, L('분'))),
      h('button', { class: 'btn ghost', type: 'submit' }, submitLabel)));
  }

  const todoCount = () => state.today.quests.filter((q) => q.kind === 'todo').length;
  function todoForm(key) {
    return questForm(key, L('예: 방 청소, 이력서 한 줄 쓰기'), L('추가'), (title, stat, diff, minutes) => {
      if (todoCount() >= Rules.MAX_TODOS) { toast(T('할 일은 하루 {0}개까지예요', Rules.MAX_TODOS)); return; }
      if (Rules.addTodo(state, title, stat, diff, minutes)) { Sfx.play('tap'); commit(); }
      else toast(L('할 일을 1~40자로 적어 주세요'));
    });
  }

  // 하루 시작: 오늘 할 일을 적는다. 적지 않아도 된다.
  function planPanel() {
    const left = state.today.leftover;
    return h('div', { class: 'panel plan' },
      h('h2', null, L('하루 시작')),
      h('p', { class: 'muted' }, L('오늘 할 일을 적으면 퀘스트가 돼요. 끝낼 때마다 공격권을 하나 받아요.')),
      left.length > 0 && h('div', { class: 'leftover' },
        h('p', { class: 'muted' }, L('어제 적어 둔 것 (오늘 다시 잡으려면 누르세요)')),
        left.map((item, i) => h('div', { class: 'list-item' },
          h('span', { class: 'grow' }, item.title),
          h('span', { class: 'muted' }, timeLabel(item)),
          h('button', { class: 'mini', 'aria-label': T('{0} 오늘 다시 넣기', item.title), onclick: () => {
            if (Rules.takeLeftover(state, i)) { Sfx.play('tap'); commit(); } else toast(T('할 일은 하루 {0}개까지예요', Rules.MAX_TODOS));
          } }, L('넣기')),
          h('button', { class: 'mini', 'aria-label': T('{0} 목록에서 빼기', item.title), onclick: () => { Rules.dropLeftover(state, i); commit(); } }, L('빼기'))))),
      todoForm('plan-title'),
      h('button', { class: 'btn', 'data-k': 'plan-go', onclick: () => { Rules.finishPlanning(state); Sfx.play('coin'); commit(); } },
        todoCount() > 0 ? T('모험 시작 (할 일 {0}개)', todoCount()) : L('적지 않고 시작')));
  }

  function routineSection() {
    return h('details', { open: routineOpen, ontoggle: (e) => { routineOpen = e.target.open; } },
      h('summary', null, T('고정 퀘스트 관리 ({0})', state.routines.length)),
      h('div', { class: 'panel' },
        h('p', { class: 'muted', style: 'margin-bottom:12px' }, L('물 마시기, 8시에 일어나기처럼 매일 하는 일이에요. 매일 다시 나타나요.')),
        questForm('routine-title', L('예: 물 한 잔 마시기'), L('추가'), (title, stat, diff, minutes) => {
          if (state.routines.length >= Rules.MAX_ROUTINES) { toast(T('고정 퀘스트는 {0}개까지예요', Rules.MAX_ROUTINES)); return; }
          if (Rules.addRoutine(state, title, stat, diff, minutes)) { Sfx.play('tap'); commit(); }
          else toast(L('이름을 1~40자로 적어 주세요'));
        }),
        state.routines.map((q) =>
          h('div', { class: 'list-item' },
            h('span', { class: 'grow' }, q.title),
            h('span', { class: 'muted' }, `${statOf(q.stat).label} · ${timeLabel(q)}`),
            desktop && h('input', {
              type: 'time', class: 'clock', value: q.at || '', 'data-k': 'at-' + q.id,
              'aria-label': T('{0} 알림 시각', q.title), title: L('알림 시각 (비우면 알리지 않아요)'),
              onchange: (e) => {
                if (Rules.setRoutineTime(state, q.id, e.target.value || null)) { commit(); toast(e.target.value ? T('{0}에 알려 드릴게요', e.target.value) : L('알림을 껐어요')); }
              },
            }),
            h('button', { class: 'mini danger', 'aria-label': T('{0} 삭제', q.title), onclick: () => { Rules.removeRoutine(state, q.id); commit(); } }, L('삭제')))),
        desktop && state.routines.length > 0 && h('p', { class: 'muted', style: 'margin-top:10px' }, L('시각을 정하면 그때 알려 드려요. 이미 끝낸 날은 알리지 않아요.'))));
  }

  // 하루 마무리: 짧은 일기
  function journalPanel() {
    const day = state.today.dayKey;
    if (journalDraft === null) journalDraft = state.journal[day] || '';
    const count = h('span', { class: 'muted' }, `${journalDraft.length} / ${Rules.JOURNAL_MAX}`);
    const area = h('textarea', {
      rows: '4',
      maxlength: String(Rules.JOURNAL_MAX),
      placeholder: L('오늘 어땠나요? 한 줄이면 충분해요.'),
      'aria-label': L('오늘의 일기'),
      'data-k': 'journal',
      oninput: (e) => { journalDraft = e.target.value; count.textContent = `${journalDraft.length} / ${Rules.JOURNAL_MAX}`; },
    });
    area.value = journalDraft;
    const save = () => {
      const levelBefore = levelNow();
      const r = Rules.setJournal(state, journalDraft);
      if (!r.ok) { toast(T('일기는 {0}자까지예요', Rules.JOURNAL_MAX)); return; }
      journalDraft = state.journal[day] || '';
      commit();
      if (r.xp) {
        Sfx.play('coin');
        toast(T('오늘을 기록했어요 +{0} EXP', r.xp));
        if (r.levelUp) showLevelUp(levelBefore);
      } else toast(L('저장했어요'));
    };
    return h('section', { class: 'panel stack' },
        h('div', { class: 'card-head', style: 'margin-bottom:0' }, h('h2', null, L('하루 마무리')), h('span', { class: 'label' }, 'JOURNAL')),
        area,
        h('div', { class: 'row journal-foot' },
          count,
          h('button', { class: 'btn ghost', 'data-k': 'journal-save', onclick: save },
            state.today.journalRewarded ? L('일기 저장') : T('일기 저장 (+{0} XP)', Rules.JOURNAL_XP))));
  }

  function customQuestSection() {
    return h('details', { open: customOpen, ontoggle: (e) => { customOpen = e.target.open; } },
      h('summary', null, T('추천에 섞을 내 퀘스트 ({0})', state.customQuests.length)),
      h('div', { class: 'panel' },
        h('p', { class: 'muted', style: 'margin-bottom:12px' }, L('여기에 적어 두면 추천 퀘스트로 가끔 나와요.')),
        questForm('custom-title', L('예: 기타 연습'), L('추가'), (title, stat, diff, minutes) => {
          if (Rules.addCustomQuest(state, title, stat, diff, minutes)) {
            commit();
            toast(L('추가했어요. 내일부터 추천에 나올 수 있어요'));
          } else toast(L('퀘스트 이름을 1~40자로 적어 주세요'));
        }),
        state.customQuests.map((q) =>
          h('div', { class: 'list-item' },
            h('span', { class: 'grow' }, q.title),
            h('span', { class: 'muted' }, `${statOf(q.stat).label} · ${timeLabel(q)}`),
            h('button', { class: 'mini danger', 'aria-label': T('{0} 삭제', q.title), onclick: () => { Rules.removeCustomQuest(state, q.id); commit(); } }, L('삭제'))))));
  }

  // 다음에 할 퀘스트 하나를 크게 보여 준다 (가장 가벼운 것부터). 그림은 지금 싸우는 몬스터.
  function banner(ordered) {
    if (focusNow()) return focusPanel();
    const next = ordered.filter((q) => !q.done).sort((a, b) => a.diff - b.diff)[0];
    const f = Rules.fieldInfo(state);
    const art = h('div', { class: 'banner-art' },
      h('span', { class: 'label' }, f.name, h('br'), `HP ${f.hp} / ${f.max}`),
      Sprites.el(f.sprite, 7, { colors: f.colors }));
    if (!next) {
      return h('section', { class: 'banner' },
        h('div', { class: 'banner-body' },
          h('span', { class: 'tag-pill' }, L('오늘 완료')),
          h('h2', null, L('오늘의 퀘스트를 모두 끝냈어요')),
          h('p', null, L('충분히 했어요. 공격권이 남았다면 몬스터를 만나러 가요.')),
          h('div', { class: 'banner-actions' },
            h('button', { class: 'btn', 'data-k': 'banner', onclick: () => goTab('battle') }, L('전투 가기 →')))),
        art);
    }
    return h('section', { class: 'banner' },
      h('div', { class: 'banner-body' },
        h('span', { class: 'tag-pill' }, next.kind === 'pick' ? L('추천 퀘스트') : next.kind === 'todo' ? L('오늘 할 일') : L('고정 퀘스트')),
        h('h2', null, next.title),
        h('p', null, T('{0}이면 충분해요. 하고 와서 완료를 누르면 공격권 1개를 받아요.', timeLabel(next))),
        h('div', { class: 'banner-actions' },
          h('button', { class: 'btn', 'data-k': 'banner', onclick: () => onToggleQuest(next) }, L('완료 →')),
          focusButton(next, 'btn ghost', 'banner-start-'),
          splitButton(next, 'banner', 'btn ghost'),
          restoreButton(next),
          reward(next)),
        isSplitting(next, 'banner') && splitForm(next)),
      art);
  }

  // 쉬는 기간 중이면 맨 위에 알려 준다
  function restNotice() {
    const r = Rules.restInfo(state);
    return r && h('div', { class: 'notice rest', role: 'status' },
      h('span', { class: 'grow' }, T('쉬는 중이에요. {0}까지 알림이 없고 연속 기록도 끊기지 않아요.', shortDate(r.to))),
      h('button', { class: 'mini', 'data-k': 'rest-end', onclick: () => { Rules.endRest(state); commit(); toast(L('쉬는 기간을 끝냈어요')); } }, L('끝내기')));
  }

  // ---------- 대시보드 (처음 보이는 화면): 지금 할 것 하나와 네 가지 요약만 ----------
  function tile(key, to, label, value, note, bar) {
    return h('button', { class: 'tile', 'data-k': key, onclick: () => goTab(to) },
      h('span', { class: 'label' }, label),
      h('b', null, value),
      bar,
      h('small', null, note),
      h('i', { class: 'tile-go', 'aria-hidden': 'true' }, '→'));
  }
  const meter = (now, max, boss) => h('div', { class: 'bar' + (boss ? ' boss' : '') }, h('i', { style: `width:${max > 0 ? (now / max) * 100 : 0}%` }));
  function homeTab() {
    const quests = state.today.quests;
    const ordered = ['routine', 'todo', 'pick'].flatMap((kind) => quests.filter((q) => q.kind === kind));
    const done = quests.filter((q) => q.done).length;
    const f = Rules.fieldInfo(state);
    const boss = state.boss;
    const left = boss ? boss.steps.filter((x) => !x.done).length : 0;
    const today = state.today.dayKey;
    const monday = Rules.addDays(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
    const active = [0, 1, 2, 3, 4, 5, 6].filter((i) => (state.history[Rules.addDays(monday, i)] || 0) > 0).length;
    const streak = Rules.currentStreak(state);
    return [
      pageHead(L('대시보드'), T('{0}님, 오늘은 하나만 해도 충분해요.', state.name), h('span', { class: 'chip' }, dateLabel(today))),
      updateNotice(),
      restNotice(),
      notices.map((n) => h('div', { class: 'notice', role: 'status' }, n)),
      banner(ordered),
      guideCard(),
      h('div', { class: 'tiles' },
        tile('home-today', 'today', L('오늘의 퀘스트'), `${done} / ${quests.length}`,
          state.today.planned ? L('전체 목록 보기') : L('할 일을 적으면 퀘스트가 돼요'), meter(done, quests.length)),
        tile('home-battle', 'battle', L('몬스터 전투'), f.name, T('공격권 {0}개', state.tickets), meter(f.hp, f.max, true)),
        tile('home-boss', 'main', L('주간 보스'),
          boss ? boss.title : L('아직 없음'),
          !boss ? L('이번 주에 잡을 큰 일을 정해 보세요') : boss.defeated ? L('보스 처치!') : T('남은 단계 {0}개', left),
          boss && meter(left, boss.steps.length, true)),
        tile('home-week', 'log', L('이번 주'), T('{0}일', active),
          streak > 1 ? T('{0}일 연속', streak) : L('한 일 있는 날'), meter(active, 7))),
    ];
  }

  function todayTab() {
    const quests = state.today.quests;
    const ordered = ['routine', 'todo', 'pick'].flatMap((kind) => quests.filter((q) => q.kind === kind));
    const doneCount = quests.filter((q) => q.done).length;
    const group = (kind, label) => {
      const list = quests.filter((q) => q.kind === kind);
      return list.length > 0 && [h('h3', null, label), list.map(questRow)];
    };
    const dateChip = h('span', { class: 'chip' }, dateLabel(state.today.dayKey));
    return [
      pageHead(L('오늘의 퀘스트'), L('오늘은 하나만 해도 충분해요. 가장 쉬운 것부터 시작해 봐요.'), dateChip),
      restNotice(),
      notices.map((n) => h('div', { class: 'notice', role: 'status' }, n)),
      !state.today.planned && planPanel(),
      banner(ordered),
      h('div', { class: 'cols' },
        h('div', { class: 'col' },
          h('section', { class: 'panel' },
            h('div', { class: 'card-head' },
              h('h2', null, L('오늘의 퀘스트')),
              h('span', { class: 'chip count-chip' }, T('{0} / {1} 완료', doneCount, quests.length))),
            group('routine', L('고정 퀘스트')),
            group('todo', L('오늘 할 일')),
            group('pick', L('추천 퀘스트')),
            h('p', { class: 'muted', style: 'margin-top:12px' }, L('현실에서 하고 와서 누르세요. 하나 끝낼 때마다 전투 공격권 1개가 쌓여요.'))),
          state.today.planned && h('details', { open: todoOpen, ontoggle: (e) => { todoOpen = e.target.open; } },
            h('summary', null, T('할 일 추가 ({0} / {1})', todoCount(), Rules.MAX_TODOS)),
            h('div', { class: 'panel' }, todoForm('todo-title'))),
          routineSection(),
          customQuestSection()),
        h('div', { class: 'col' },
          weekCard(),
          statsCard(),
          journalPanel())),
    ];
  }

  // ---------- 몬스터 전투 ----------
  const FIELD_SCALE = 7;
  let attacking = false;
  function battleTab() {
    const f = Rules.fieldInfo(state);
    const damage = Rules.attackDamage(state);
    const canvas = h('canvas', { class: 'battle', width: '640', height: '300', role: 'img', 'aria-label': T('{0}, 체력 {1} / {2}', f.name, f.hp, f.max) });
    Scene.drawIdle(canvas, { look: heroLook(), sprite: f.sprite, colors: f.colors, theme: f.theme, scale: FIELD_SCALE });
    const onAttack = () => {
      if (attacking) return;
      const levelBefore = levelNow();
      const look = heroLook();
      const r = Rules.attack(state, Math.random);
      if (!r.ok) { toast(L('공격권이 없어요. 퀘스트를 끝내면 생겨요')); return; }
      saveOnly(); // 기록은 바로 저장하고, 화면은 전투 장면이 끝난 뒤에 바꾼다
      attacking = true;
      attackBtn.disabled = true;
      const after = Rules.fieldInfo(state);
      Scene.playBattle(canvas, {
        look,
        sprite: r.monster.sprite,
        colors: r.monster.colors,
        theme: r.monster.theme,
        name: r.monster.name,
        scale: FIELD_SCALE,
        damage: `-${r.damage}`,
        dies: r.killed,
        lines: r.killed
          ? [{ text: L('처치!'), color: Scene.C.gold }, { text: `+${r.xp} XP`, color: Scene.C.xp }, { text: `+${r.gold} G`, color: Scene.C.gold }]
          : [{ text: T('남은 체력 {0} / {1}', after.hp, after.max), color: Scene.C.hp }],
      }, () => {
        attacking = false;
        if (r.killed) Sfx.play('victory');
        render();
        if (r.zoneCleared) toast(T('{0} 돌파! 다음은 {1}', r.monster.zoneName, after.zoneName));
        afterBattle({ drop: r.drop, jobChange: null }, levelBefore);
      });
    };
    const attackBtn = h('button', { class: 'btn', 'data-k': 'attack', disabled: state.tickets < 1 || attacking, onclick: onAttack },
      Sprites.el('sword', 1), L('공격하기 · 공격권 1개 사용'));
    return [
      pageHead(L('몬스터 전투'), L('현실 퀘스트를 끝내고 얻은 공격권으로 한 턴씩 싸워요.'),
        h('span', { class: 'chip' }, T('{0}구역 · {1}', f.zone, f.zoneName))),
      h('div', { class: 'cols' },
        h('div', { class: 'col' },
          h('section', { class: 'panel' },
            h('div', { class: 'card-head' },
              h('h2', null, f.name, ' ', h('span', { class: 'chip' }, `LV.${String(f.level).padStart(2, '0')}`),
                f.isBoss && [' ', h('span', { class: 'chip boss-chip' }, L('구역 보스'))]),
              h('span', { class: 'label' }, `BATTLE ${String(state.kills + 1).padStart(2, '0')}`)),
            h('div', { class: 'bar-label', style: 'margin-top:0' }, h('span', null, 'HP'), h('span', null, `${f.hp} / ${f.max}`)),
            h('div', { class: 'bar boss', style: 'margin:6px 0 12px', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': f.max, 'aria-valuenow': f.hp, 'aria-label': L('몬스터 체력') },
              h('i', { style: `width:${(f.hp / f.max) * 100}%` })),
            canvas,
            h('div', { class: 'zone-steps', role: 'img', 'aria-label': T('{0} {1}마리 중 {2}번째', f.zoneName, f.zoneSize, f.slot) + (f.isBoss ? L(', 구역 보스') : '') },
              Array.from({ length: f.zoneSize }, (_, i) => h('i', {
                class: (i + 1 < f.slot ? 'done' : i + 1 === f.slot ? 'now' : '') + (i + 1 === f.zoneSize ? ' last' : ''),
              }, i + 1 === f.zoneSize ? L('보스') : i + 1 < f.slot ? '✓' : String(i + 1)))),
            h('div', { class: 'card-head', style: 'margin:16px 0 8px' }, h('h2', null, L('전투 로그')), h('span', { class: 'label' }, `KILLS ${state.kills}`)),
            state.battleLog.length === 0
              ? h('p', { class: 'muted' }, L('아직 기록이 없어요. 공격권으로 첫 공격을 해 보세요.'))
              : state.battleLog.map((line, i) => h('p', { class: 'log-line' + (i === 0 ? ' new' : '') }, line)))),
        h('div', { class: 'col' },
          h('section', { class: 'panel stack' },
            h('div', { class: 'card-head', style: 'margin-bottom:0' }, h('h2', null, L('내 공격')), h('span', { class: 'label' }, 'MY TURN')),
            h('div', { class: 'ticket-box' },
              h('span', { class: 'mon' }, Sprites.el('sword', 2)),
              h('span', { class: 'grow' },
                h('span', { class: 'quest-title' }, L('보유 공격권')),
                h('span', { class: 'quest-meta' }, L('퀘스트 하나에 1개'))),
              h('b', null, T('{0}개', state.tickets))),
            h('div', { class: 'bar-label' }, h('span', null, L('예상 피해')), h('span', null, `${damage} DMG`)),
            attackBtn,
            state.tickets < 1 && h('button', { class: 'btn ghost', onclick: () => goTab('today') }, L('← 오늘의 퀘스트로'))),
          h('section', { class: 'panel' },
            h('div', { class: 'card-head' }, h('h2', null, L('처치 보상'))),
            h('div', { class: 'row' },
              h('div', { class: 'stat' }, h('span', { class: 'muted' }, L('경험치')), h('b', { class: 'r-xp' }, `+${Rules.KILL_XP * (f.isBoss ? 2 : 1)} XP`)),
              h('div', { class: 'stat' }, h('span', { class: 'muted' }, L('골드')), h('b', { class: 'r-gold' }, `+${Rules.KILL_GOLD * (f.isBoss ? 2 : 1)} G`))),
            h('p', { class: 'muted', style: 'margin-top:12px' }, f.isBoss
              ? L('구역 보스는 보상이 두 배고, 희귀 이상 장비를 반드시 떨어뜨려요.')
              : T('가끔 장비도 떨어뜨려요. {0}마리 더 잡으면 구역 보스가 나와요.', f.zoneSize - f.slot))),
          h('section', { class: 'panel' },
            h('p', null, h('b', null, L('한 번만 해도 충분해요.'))),
            h('p', { class: 'muted' }, L('몬스터 체력은 저장돼요. 시간 제한도 없으니 나중에 이어서 싸워요.'))))),
    ];
  }

  // ---------- 보스와 메인 퀘스트 ----------
  function onBossStep(i) {
    const wasDone = state.boss.steps[i].done;
    const levelBefore = levelNow();
    const r = Rules.toggleBossStep(state, i, Math.random);
    commit();
    if (wasDone) { Sfx.play('undo'); return; }
    const left = state.boss.steps.filter((s) => !s.done).length;
    returnFocus = document.activeElement;
    battle({
      sprite: 'boss',
      name: state.boss.title,
      scale: 8,
      damage: '-1',
      dies: r.defeated,
      lines: r.defeated
        ? [{ text: L('보스 처치!'), color: Scene.C.gold }, { text: `+${Rules.BOSS_REWARD} EXP`, color: Scene.C.xp }, { text: T('+{0} 골드', Rules.BOSS_REWARD), color: Scene.C.gold }]
        : [{ text: T('보스 체력 {0} / {1}', left, state.boss.steps.length), color: Scene.C.hp }],
    }, () => {
      if (r.defeated) Sfx.play('victory');
      afterBattle({ drop: r.drop, jobChange: null }, levelBefore);
    });
  }

  function bossPanel() {
    const boss = state.boss;
    if (!boss) {
      const title = h('input', { type: 'text', maxlength: '40', placeholder: L('예: 이력서 초안 쓰기'), autocomplete: 'off' });
      const steps = [0, 1, 2, 3, 4].map((i) =>
        h('input', { type: 'text', maxlength: '60', placeholder: i === 0 ? L('1단계 (예: 양식 찾기)') : T('{0}단계 (선택)', i + 1), 'aria-label': T('{0}단계', i + 1), autocomplete: 'off' }));
      const submit = (e) => {
        e.preventDefault();
        if (Rules.setBoss(state, title.value, steps.map((s) => s.value), new Date())) { Sfx.play('hit'); commit(); }
        else toast(L('이번 주 목표와 단계를 하나 이상 적어 주세요'));
      };
      return h('form', { class: 'panel stack', onsubmit: submit },
        h('label', { class: 'field' }, h('span', null, L('이번 주 목표')), title),
        steps,
        h('button', { class: 'btn', type: 'submit' }, L('보스 등장시키기')));
    }
    const left = boss.steps.filter((s) => !s.done).length;
    return h('div', { class: 'panel' },
      h('div', { class: 'boss-head' },
        h('div', { class: 'portrait boss-portrait' }, Sprites.el('boss', 5, { alpha: boss.defeated ? 0.3 : 1 })),
        h('div', { class: 'grow' },
          h('div', { class: 'boss-title' }, boss.title),
          h('div', { class: 'bar boss', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': boss.steps.length, 'aria-valuenow': left, 'aria-label': L('보스 체력') },
            h('i', { style: `width:${(left / boss.steps.length) * 100}%` })),
          h('div', { class: 'bar-label' }, h('span', null, T('체력 {0} / {1}', left, boss.steps.length)), h('span', null, T('처치 보상 +{0}', Rules.BOSS_REWARD))))),
      boss.steps.map((s, i) =>
        h('button', {
          class: 'boss-step' + (s.done ? ' done' : ''),
          'data-k': 'b' + i,
          disabled: boss.defeated,
          'aria-pressed': String(s.done),
          onclick: () => onBossStep(i),
        }, h('span', { class: 'check' }, s.done ? '✓' : ''), h('span', null, s.text))),
      boss.defeated && h('div', { class: 'victory' }, T('보스 처치! +{0} EXP +{1} 골드', Rules.BOSS_REWARD, Rules.BOSS_REWARD)),
      h('div', { style: 'margin-top:12px' },
        boss.defeated
          ? h('p', { class: 'muted', style: 'text-align:center' }, L('다음 보스는 월요일에 나타나요. 이번 주는 이겼어요!'))
          : h('button', { class: 'btn ghost', onclick: () => confirmBox(L('지금 보스를 내려놓고 새로 정할까요?'), L('바꾸기'), () => { Rules.clearBoss(state); commit(); }) }, L('보스 바꾸기'))));
  }

  function mainTab() {
    const goal = h('input', { type: 'text', maxlength: '60', value: state.mainQuest, placeholder: L('예: 아르바이트 시작하기'), 'aria-label': L('3개월 뒤 되고 싶은 모습'), autocomplete: 'off' });
    const saveGoal = (e) => {
      e.preventDefault();
      state.mainQuest = goal.value.trim();
      commit();
      toast(L('메인 퀘스트를 저장했어요'));
    };
    return [
      pageHead(L('주간 보스'), L('이번 주에 잡을 큰 일 하나를 작게 쪼개요. 단계를 끝낼 때마다 한 대씩 때려요.')),
      bossPanel(),
      h('h2', null, L('메인 퀘스트 · 3개월 뒤 되고 싶은 모습')),
      h('form', { class: 'panel stack', onsubmit: saveGoal }, goal, h('button', { class: 'btn ghost', type: 'submit' }, L('저장'))),
    ];
  }

  // ---------- 장비 ----------
  function gearTab() {
    const owned = state.inventory.map(ItemData.byId).filter(Boolean);
    const b = Rules.bonuses(state, { stat: null });
    const bonus = [b.xpPct ? `EXP +${b.xpPct}%` : '', b.goldPct ? T('골드 +{0}%', b.goldPct) : ''].filter(Boolean).join(' · ');
    return [
      pageHead(L('장비'), L('몬스터가 가끔 장비를 떨어뜨려요. 누르면 입거나 벗어요.'),
        h('span', { class: 'chip' }, T('{0} / {1} 수집', owned.length, ItemData.ITEMS.length))),
      h('div', { class: 'panel gear-hero' },
        h('div', { class: 'portrait' }, Sprites.heroEl(8, heroLook())),
        h('div', { class: 'grow' },
          h('div', { class: 'boss-title' }, Rules.title(state)),
          h('p', null, bonus ? T('장비 보너스: {0}', bonus) : L('장비 보너스 없음')),
          h('p', { class: 'muted' }, state.job
            ? T('직업 {0}: {1} 퀘스트 EXP +{2}%', QuestData.JOBS[state.job], statOf(state.job).label, Rules.JOB_XP_PCT)
            : T('직업은 한 스탯이 {0}이 되면 열려요.', Rules.JOB_MIN_STAT)))),
      ItemData.SLOTS.map((slot) => {
        const items = owned.filter((it) => it.slot === slot.id);
        return [
          h('h3', null, slot.label),
          items.length === 0
            ? h('p', { class: 'hint' }, L('아직 없어요. 몬스터가 가끔 떨어뜨려요.'))
            : items.map((it) => {
              const on = state.equipped[slot.id] === it.id;
              const rarity = ItemData.RARITY[it.rarity];
              return h('button', {
                class: 'item' + (on ? ' on' : ''),
                'data-k': 'i' + it.id,
                'aria-pressed': String(on),
                onclick: () => {
                  if (on) Rules.unequip(state, slot.id); else Rules.equip(state, it.id);
                  Sfx.play('tap');
                  commit();
                },
              },
              h('span', { class: 'mon', style: `border-color:${rarity.color}` }, itemIcon(it, 4)),
              h('span', { class: 'quest-body' },
                h('span', { class: 'quest-title', style: `color:${rarity.color}` }, it.name),
                h('span', { class: 'quest-meta' }, `${L(rarity.label)} · ${ItemData.bonusText(it)}`)),
              h('span', { class: 'item-state' }, on ? L('장착 중') : L('장착')));
            }),
        ];
      }),
      h('p', { class: 'hint', style: 'margin-top:18px' }, T('모은 장비 {0} / {1} · 주간 보스는 반드시 희귀 이상을 떨어뜨려요.', owned.length, ItemData.ITEMS.length)),
    ];
  }

  // ---------- 상점 ----------
  let editingReward = null; // 고치는 중인 보상의 id
  function rewardEditRow(r) {
    const title = h('input', { type: 'text', maxlength: '40', value: L(r.title), 'aria-label': L('보상 이름'), autocomplete: 'off', 'data-k': 'reward-title' });
    const price = h('input', { type: 'number', min: '1', max: '99999', step: '1', value: String(r.price), 'aria-label': L('가격 (골드)'), inputmode: 'numeric', 'data-k': 'reward-price' });
    const stop = () => { editingReward = null; render(); };
    const save = (e) => {
      e.preventDefault();
      // 기본 보상은 화면 언어로 보여 준다. 이름을 건드리지 않았으면 원래 이름을 그대로 둔다 (언어를 바꿔도 따라오게).
      const name = title.value.trim() === L(r.title) ? r.title : title.value;
      if (!Rules.editReward(state, r.id, name, Number(price.value))) { toast(L('이름과 1~99999 사이의 가격을 적어 주세요')); return; }
      editingReward = null;
      Sfx.play('tap');
      commit();
    };
    return h('form', { class: 'list-item reward-edit', onsubmit: save, onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } } },
      title, price,
      h('button', { class: 'mini', type: 'submit', 'data-k': 'reward-save' }, L('저장')),
      h('button', { class: 'mini', type: 'button', onclick: stop }, L('취소')));
  }

  function shopTab() {
    const title = h('input', { type: 'text', maxlength: '40', placeholder: L('보상 이름'), 'aria-label': L('보상 이름'), autocomplete: 'off' });
    const price = h('input', { type: 'number', min: '1', max: '99999', step: '1', placeholder: L('가격'), 'aria-label': L('가격 (골드)'), inputmode: 'numeric' });
    const add = (e) => {
      e.preventDefault();
      if (Rules.addReward(state, title.value, Number(price.value))) commit();
      else toast(L('이름과 1~99999 사이의 가격을 적어 주세요'));
    };
    return [
      pageHead(L('상점'), L('모은 골드로 나에게 보상을 줘요. 게임도 여기서 당당하게 사요.'),
        h('span', { class: 'chip gold' }, coin(1), `${state.gold} G`)),
      h('div', { class: 'panel' },
        state.shop.length === 0 && h('p', { class: 'muted' }, L('아래에서 받고 싶은 보상을 추가해 보세요.')),
        state.shop.map((r) => editingReward === r.id ? rewardEditRow(r) :
          h('div', { class: 'list-item' },
            h('span', { class: 'grow' }, r.title),
            h('span', { class: 'price' }, coin(2), r.price),
            h('button', {
              class: 'buy',
              disabled: state.gold < r.price,
              onclick: () => confirmBox(T('"{0}"을(를) {1} 골드로 살까요?', r.title, r.price), L('구매'), () => {
                if (Rules.buyReward(state, r.id, new Date())) { Sfx.play('buy'); commit(); toast(T('{0} 획득! 즐기고 와요', r.title)); }
                else toast(L('골드가 모자라요'));
              }),
            }, L('구매')),
            h('button', { class: 'mini', 'aria-label': T('{0} 고치기', r.title), 'data-k': 'reward-edit', onclick: () => { editingReward = r.id; render(); const f = document.querySelector('[data-k="reward-title"]'); if (f) { f.focus(); f.select(); } } }, L('고치기')),
            h('button', { class: 'mini danger', 'aria-label': T('{0} 삭제', r.title), onclick: () => { Rules.removeReward(state, r.id); commit(); } }, L('삭제'))))),
      h('h2', null, L('보상 추가')),
      h('form', { class: 'panel stack', onsubmit: add },
        h('div', { class: 'row' }, title, price),
        h('button', { class: 'btn ghost', type: 'submit' }, L('추가'))),
      h('h2', null, L('최근 구매')),
      h('div', { class: 'panel' },
        state.purchases.length === 0
          ? h('p', { class: 'muted' }, L('아직 구매한 보상이 없어요.'))
          : state.purchases.slice(0, 5).map((p) =>
            h('div', { class: 'list-item' },
              h('span', { class: 'grow' }, p.title),
              h('span', { class: 'muted' }, p.dayKey.slice(5).replace('-', '/')),
              h('span', { class: 'price' }, `-${p.price}`)))),
    ];
  }

  // ---------- 기록 ----------
  function exportData() {
    downloadText(JSON.stringify(state, null, 2), `life-rpg-${state.today.dayKey}.json`);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onerror = () => toast(L('파일을 읽지 못했어요'));
    reader.onload = () => {
      let next;
      try {
        next = Storage_.parseImport(String(reader.result));
      } catch (e) {
        toast(e.message);
        return;
      }
      confirmBox(L('지금 데이터를 이 파일의 내용으로 바꿀까요?'), L('바꾸기'), () => {
        state = next;
        journalDraft = null;
        beginDay();
        commit();
        toast(L('가져왔어요'));
      });
    };
    reader.readAsText(file);
  }

  // ---------- 알림과 자동 실행 (설치한 프로그램에서만) ----------
  function desktopSection() {
    if (!desktop) {
      return [h('h2', null, L('알림')), h('div', { class: 'panel' }, h('p', { class: 'muted' }, L('알림과 자동 실행은 설치한 프로그램에서 쓸 수 있어요.')))];
    }
    const p = desktopPrefs || { autoLaunch: false, keepInTray: false, canAutoLaunch: false };
    const setPref = (key) => () => desktop.setPref(key, !p[key]).then((next) => { if (next) { desktopPrefs = next; Sfx.play('tap'); render(); } });
    const toggle = (key, label, note, disabled) => h('button', {
      class: 'btn ghost toggle', 'data-k': 'pref-' + key, role: 'switch', 'aria-checked': String(!!p[key]), disabled: !!disabled, onclick: setPref(key),
    }, h('span', { class: 'grow' }, h('b', null, label), h('small', null, note)), h('i', { class: 'switch' + (p[key] ? ' on' : ''), 'aria-hidden': 'true' }));
    const clock = h('input', {
      type: 'time', class: 'clock', value: state.remindAt || '', 'data-k': 'remind-at', 'aria-label': L('하루 알림 시각'),
      onchange: (e) => {
        if (Rules.setRemindAt(state, e.target.value || null)) { commit(); toast(e.target.value ? T('매일 {0}에 알려 드릴게요', e.target.value) : L('하루 알림을 껐어요')); }
      },
    });
    return [
      h('h2', null, L('알림')),
      h('div', { class: 'panel stack' },
        h('div', { class: 'list-item' },
          h('span', { class: 'grow' }, h('b', null, L('하루 알림')), h('small', { class: 'muted block' }, L('정한 시각에 한 번 알려요. 그날 이미 하나라도 했으면 알리지 않아요.'))),
          clock,
          state.remindAt && h('button', { class: 'mini', 'aria-label': L('하루 알림 끄기'), onclick: () => { Rules.setRemindAt(state, null); commit(); } }, L('끄기'))),
        h('p', { class: 'muted' }, L('고정 퀘스트마다 따로 알림 시각을 정할 수도 있어요 (오늘의 퀘스트 → 고정 퀘스트 관리).')),
        toggle('keepInTray', L('닫아도 켜 두기'), L('창을 닫아도 작업 표시줄 구석(시계 옆)에 남아서 알림을 보내요. 끝내려면 그 아이콘을 오른쪽 클릭 → 끝내기.')),
        toggle('autoLaunch', L('컴퓨터를 켜면 같이 켜기'), p.canAutoLaunch ? L('윈도우에 로그인하면 자동으로 열려요.') : L('설치한 프로그램에서만 켤 수 있어요.'), !p.canAutoLaunch),
        h('button', { class: 'btn ghost', 'data-k': 'notify-test', onclick: () => desktop.testNotification().then((ok) => { if (!ok) toast(L('알림을 띄우지 못했어요. 윈도우 설정에서 알림이 꺼져 있는지 확인해 주세요')); }) }, L('알림 시험해 보기')),
        h('p', { class: 'muted' }, L('알림은 프로그램이 켜져 있을 때만 와요. 그래서 위 두 가지를 같이 켜 두는 걸 권해요.'))),
    ];
  }

  // ---------- 주간 돌아보기 ----------
  const shortDate = (key) => {
    const d = new Date(key + 'T00:00:00Z');
    return english() ? `${EN_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` : `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
  };
  // 한 주를 모아 보여 주는 내용 (기록 탭과 새 주 알림 창이 같이 쓴다)
  function reviewBody(w) {
    const cells = w.days.map((d, i) => {
      const st = d.state === 'before' ? 'future' : d.state === 'today' ? '' : d.state;
      const say = d.state === 'done' ? T('{0}개', d.count) : d.state === 'rest' ? L('휴식') : d.state === 'today' ? L('오늘') : '';
      return h('div', { class: `wd ${st}` + (d.key === state.today.dayKey ? ' today' : ''), title: T('{0}요일 {1}', WEEKDAYS[i], say).trim() },
        h('i', null, d.state === 'done' ? d.count : d.state === 'rest' ? '·' : ''), h('span', null, WEEKDAYS[i]));
    });
    const most = Math.max(1, ...STATS.map((s) => w.stats[s.id]));
    const counted = STATS.some((s) => w.stats[s.id] > 0);
    return [
      h('div', { class: 'week' }, cells),
      h('div', { class: 'row review-nums' },
        h('div', { class: 'stat' }, h('span', { class: 'muted' }, L('끝낸 퀘스트')), h('b', null, w.quests)),
        h('div', { class: 'stat' }, h('span', { class: 'muted' }, L('한 일 있는 날')), h('b', null, w.activeDays)),
        h('div', { class: 'stat' }, h('span', { class: 'muted' }, L('잡은 몬스터')), h('b', null, w.kills))),
      w.quests === 0
        ? h('p', { class: 'muted' }, w.days.some((d) => d.state === 'today') ? L('이번 주는 이제 시작이에요. 하나만 해도 충분해요.') : L('쉬어 간 주예요.'))
        : w.topStat && h('p', null, T('이 주에는 '), h('b', { class: `stat-text stat-${w.topStat}` }, statOf(w.topStat).label), T('{0} 가장 많이 키웠어요.', particle(statOf(w.topStat).label))),
      counted && h('div', { class: 'sbars' }, STATS.map((s) => h('div', { class: 'sbar' },
        h('span', null, s.label),
        h('div', { class: 'bar', role: 'img', 'aria-label': T('{0} {1}개', s.label, w.stats[s.id]) }, h('i', { class: `fill-${s.id}`, style: `width:${(w.stats[s.id] / most) * 100}%` })),
        h('b', null, w.stats[s.id])))),
      w.journals.length > 0 && [
        h('h3', null, L('이 주의 일기')),
        w.journals.map((j) => h('div', { class: 'review-journal' },
          h('span', { class: 'label' }, shortDate(j.key)), h('p', { class: 'journal-text' }, j.text))),
      ],
    ];
  }
  function reviewSection() {
    const thisWeek = Rules.weekStart(state.today.dayKey);
    const firstWeek = Rules.weekStart(Object.keys(state.history).sort()[0] || state.today.dayKey);
    const monday = reviewWeek && reviewWeek >= firstWeek && reviewWeek <= thisWeek ? reviewWeek : thisWeek;
    const w = Rules.weekReview(state, monday);
    const move = (days) => () => { reviewWeek = Rules.addDays(monday, days); Sfx.play('tap'); render(); };
    return h('section', { class: 'panel review' },
      h('div', { class: 'card-head' },
        h('h2', null, monday === thisWeek ? L('이번 주') : monday === Rules.addDays(thisWeek, -7) ? L('지난주') : L('그 주'), ' ',
          h('span', { class: 'muted' }, `${shortDate(w.start)} ~ ${shortDate(w.end)}`)),
        h('span', { class: 'row review-nav' },
          h('button', { class: 'mini', 'data-k': 'review-prev', disabled: monday <= firstWeek, 'aria-label': L('이전 주'), onclick: move(-7) }, L('‹ 이전')),
          h('button', { class: 'mini', 'data-k': 'review-next', disabled: monday >= thisWeek, 'aria-label': L('다음 주'), onclick: move(7) }, L('다음 ›')))),
      reviewBody(w));
  }
  // 새 주의 첫 화면에서 지난주를 한 번 보여 준다
  function showReview(monday) {
    const w = Rules.weekReview(state, monday);
    const done = () => { Rules.markReviewSeen(state, monday); saveOnly(); closeOverlay(); };
    const ok = h('button', { class: 'btn', 'data-k': 'review-ok', onclick: done }, L('이번 주 시작하기'));
    overlayRoot.replaceChildren(
      h('div', { class: 'scrim' },
        h('div', { class: 'panel modal review', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('지난주 돌아보기') },
          h('span', { class: 'label' }, `${shortDate(w.start)} ~ ${shortDate(w.end)}`),
          h('h1', null, L('지난주 돌아보기')),
          reviewBody(w),
          ok)));
    overlaySkip = done;
    ok.focus();
  }

  // 고른 날의 기록: 끝낸 퀘스트, 일기, 산 보상
  function dayDetail(key) {
    const v = Rules.dayView(state, key);
    const kindLabel = { pick: L('추천'), todo: L('할 일'), routine: L('고정') };
    return h('section', { class: 'panel day-detail' },
      h('div', { class: 'card-head' },
        h('h2', null, dateLabel(key), v.isToday ? L(' (오늘)') : ''),
        h('span', { class: 'chip' + (v.count > 0 ? ' count-chip' : '') }, v.count > 0 ? T('퀘스트 {0}개', v.count) : v.isToday ? L('진행 중') : L('휴식'))),
      h('h3', null, L('끝낸 퀘스트')),
      v.done.length > 0
        ? v.done.map((q) => h('div', { class: 'list-item' },
          h('span', { class: `mon stat-${q.stat}`, 'aria-hidden': 'true' }, statOf(q.stat).label[0]),
          h('span', { class: 'grow' }, q.title, q.from && h('small', { class: 'muted' }, T(' · 원래: {0}', q.from))),
          h('span', { class: 'muted' }, `${statOf(q.stat).label} · ${kindLabel[q.kind]}`)))
        : h('p', { class: 'muted' }, v.count > 0 && !v.known
          ? T('{0}개를 끝냈어요. 어떤 퀘스트였는지는 이 버전부터 남아요.', v.count)
          : v.isToday ? L('아직 없어요. 하나만 해도 충분해요.') : L('쉰 날이에요.')),
      h('h3', null, L('일기')),
      v.journal ? h('p', { class: 'journal-text' }, v.journal) : h('p', { class: 'muted' }, v.isToday ? L('오늘의 퀘스트 화면 아래에서 쓸 수 있어요.') : L('쓰지 않은 날이에요.')),
      v.purchases.length > 0 && [
        h('h3', null, L('산 보상')),
        v.purchases.map((p) => h('div', { class: 'list-item' }, h('span', { class: 'grow' }, p.title), h('span', { class: 'price' }, `-${p.price} G`))),
      ]);
  }

  function logTab() {
    const today = state.today.dayKey;
    const first = Object.keys(state.history).sort()[0] || today;
    const picked = logDay && logDay >= first && logDay <= today && Rules.dayDiff(logDay, today) <= 29 ? logDay : today;
    const days = [];
    for (let i = 29; i >= 0; i--) {
      const key = Rules.addDays(today, -i);
      const dayNum = Number(key.slice(8));
      if (key < first) {
        days.push(h('div', { class: 'day none', 'aria-hidden': 'true' }));
        continue;
      }
      const count = Math.max(0, state.history[key] || 0);
      const label = count > 0 ? T('{0}개', count) : key === today ? L('오늘') : L('휴식');
      const wrote = key in state.journal;
      days.push(h('button', {
        class: `day lv${Math.min(3, count)}` + (key === today ? ' today' : '') + (key === picked ? ' picked' : ''),
        'data-k': 'day' + key,
        'aria-pressed': String(key === picked),
        'aria-label': `${dateLabel(key)} ${label}` + (wrote ? L(', 일기 있음') : ''),
        title: `${key} · ${label}` + (wrote ? L(' · 일기') : ''),
        onclick: () => { logDay = key; Sfx.play('tap'); render(); },
      }, h('span', null, dayNum), h('small', null, label), wrote && h('i', { class: 'day-dot', 'aria-hidden': 'true' })));
    }
    return [
      pageHead(L('모험 기록'), L('쉰 날도 기록의 일부예요.')),
      h('h2', null, L('주간 돌아보기')),
      reviewSection(),
      h('h2', null, L('최근 30일')),
      h('div', { class: 'panel' }, h('div', { class: 'cal' }, days),
        h('p', { class: 'muted', style: 'margin-top:12px' }, L('날짜를 누르면 그날의 기록을 볼 수 있어요.'))),
      dayDetail(picked),
      h('h2', null, L('누적')),
      h('div', { class: 'totals' },
        h('div', { class: 'panel' }, h('b', null, state.totalDone), h('span', null, L('끝낸 퀘스트'))),
        h('div', { class: 'panel' }, h('b', null, state.kills), h('span', null, L('잡은 몬스터'))),
        h('div', { class: 'panel' }, h('b', null, state.bestStreak), h('span', null, L('최장 연속 (일)'))),
        h('div', { class: 'panel' }, h('b', null, state.bossesDefeated), h('span', null, L('잡은 보스')))),
    ];
  }

  // ---------- 설정 (왼쪽 아래 버튼으로 연다) ----------
  // 언어를 바꾸면 화면 전체를 새로 그려야 해서 다시 연다 (기록은 그대로다)
  function setLanguage(id) {
    if (!Prefs.set('lang', id)) return;
    if (desktop) desktop.setPref('lang', id).then(() => window.location.reload());
    else window.location.reload();
  }
  function setTheme(id) {
    if (!Prefs.set('theme', id)) return;
    if (desktop) desktop.setPref('theme', id);
    Sfx.play('tap');
    render();
  }
  // 고르는 버튼 줄 (하나만 켜진다)
  const choices = (key, options, current, onPick) => h('div', { class: 'seg', role: 'group' }, options.map((o) => h('button', {
    class: 'seg-btn' + (o.id === current ? ' on' : ''), 'data-k': `${key}-${o.id}`, 'aria-pressed': String(o.id === current),
    onclick: () => { if (o.id !== current) onPick(o.id); },
  }, o.label)));
  const settingRow = (label, note, control) => h('div', { class: 'setting' },
    h('div', { class: 'grow' }, h('b', null, label), note && h('small', { class: 'muted block' }, note)), control);
  const switchRow = (key, label, note, on, onToggle, disabled) => h('button', {
    class: 'btn ghost toggle', 'data-k': key, role: 'switch', 'aria-checked': String(!!on), disabled: !!disabled, onclick: onToggle,
  }, h('span', { class: 'grow' }, h('b', null, label), note && h('small', null, note)), h('i', { class: 'switch' + (on ? ' on' : ''), 'aria-hidden': 'true' }));

  function paceSection() {
    const pace = state.pace;
    const setPace = (patch, message) => { if (Rules.setPace(state, patch)) { Sfx.play('tap'); commit(); if (message) toast(message); } };
    const hours = h('select', {
      'aria-label': L('하루가 바뀌는 시각'), 'data-k': 'pace-day',
      onchange: (e) => setPace({ dayStart: Number(e.target.value) }),
    }, Array.from({ length: 13 }, (_, i) => h('option', { value: i, selected: i === pace.dayStart }, i === 0 ? L('자정') : i === 12 ? L('낮 12시') : T('새벽 {0}시', i))));
    const rest = Rules.restInfo(state);
    const days = h('input', { type: 'number', min: '1', max: String(Rules.MAX_REST_DAYS), step: '1', value: '3', 'aria-label': L('쉴 날 수'), 'data-k': 'rest-days', inputmode: 'numeric' });
    return [
      h('h2', null, L('내 페이스')),
      h('div', { class: 'panel stack' },
        settingRow(L('하루가 바뀌는 시각'), L('이 시각 전까지는 전날로 쳐요. 늦게 자는 편이면 늦추세요.'), hours),
        settingRow(L('추천 퀘스트 개수'), L('매일 받는 추천 퀘스트 수예요. 힘든 시기엔 1개만 받아도 돼요. 내일부터 바뀌어요.'),
          choices('pace-picks', [1, 2, 3, 4, 5].map((n) => ({ id: n, label: String(n) })), pace.picks, (n) => setPace({ picks: n }))),
        h('div', { class: 'setting wrap' },
          h('div', { class: 'grow' }, h('b', null, L('추천에 나오는 스탯')), h('small', { class: 'muted block' }, L('끄면 그 스탯의 추천 퀘스트가 나오지 않아요. 하나는 켜 두어야 해요. 내일부터 바뀌어요.'))),
          h('div', { class: 'seg', role: 'group' }, STATS.map((st) => {
            const on = !pace.skip.includes(st.id);
            return h('button', {
              class: `seg-btn stat-${st.id}` + (on ? ' on' : ''), 'data-k': 'pace-stat-' + st.id, 'aria-pressed': String(on),
              onclick: () => {
                const skip = on ? pace.skip.concat(st.id) : pace.skip.filter((id) => id !== st.id);
                if (!Rules.setPace(state, { skip })) { toast(L('하나는 켜 두어야 해요')); return; }
                Sfx.play('tap'); commit();
              },
            }, st.label);
          })))),
      h('h2', null, L('쉬는 기간')),
      h('div', { class: 'panel stack' },
        h('p', { class: 'muted' }, L('아프거나 여행 갈 때 쓰세요. 쉬는 동안은 알림이 없고 연속 기록이 끊기지 않아요. 기록에는 휴식으로 남아요.')),
        rest
          ? settingRow(T('쉬는 중 · {0}일 남음', rest.daysLeft), T('{0}까지', dateLabel(rest.to)),
            h('button', { class: 'btn ghost fit', 'data-k': 'rest-end2', onclick: () => { Rules.endRest(state); commit(); toast(L('쉬는 기간을 끝냈어요')); } }, L('끝내기')))
          : h('form', {
            class: 'setting',
            novalidate: true,
            onsubmit: (e) => {
              e.preventDefault();
              if (!Rules.startRest(state, Number(days.value))) { toast(T('1~{0}일 사이로 적어 주세요', Rules.MAX_REST_DAYS)); return; }
              commit();
              toast(L('푹 쉬고 와요'));
            },
          }, h('div', { class: 'grow' }, h('b', null, L('오늘부터 쉬기'))),
          h('label', { class: 'unit' }, days, h('span', null, L('일간'))),
          h('button', { class: 'btn ghost fit', type: 'submit', 'data-k': 'rest-start' }, L('쉬기 시작')))),
    ];
  }

  function lookSection() {
    const p = Prefs.get();
    const vol = h('input', {
      type: 'range', min: '0', max: '100', step: '10', value: String(p.volume), 'aria-label': L('소리 크기'), 'data-k': 'volume',
      disabled: !Sfx.isEnabled(), onchange: (e) => { Prefs.set('volume', Number(e.target.value)); Sfx.play('coin'); render(); },
    });
    return [
      h('h2', null, L('화면')),
      h('div', { class: 'panel stack' },
        h('div', { class: 'setting wrap' },
          h('div', { class: 'grow' }, h('b', null, L('테마'))),
          h('div', { class: 'swatches', role: 'group' }, Prefs.THEMES.map((t) => h('button', {
            class: 'swatch' + (t.id === p.theme ? ' on' : ''), 'data-theme': t.id, 'data-k': 'theme-' + t.id,
            'aria-pressed': String(t.id === p.theme), onclick: () => setTheme(t.id),
          }, h('i', { 'aria-hidden': 'true' }), h('span', null, t.label))))),
        settingRow(L('글자 크기'), null, choices('font', Prefs.FONTS, p.font, (id) => { Prefs.set('font', id); render(); })),
        switchRow('skip-battle', L('전투 장면 건너뛰기'), L('공격할 때 움직이는 장면 없이 결과만 보여 줘요.'), p.skipBattle,
          () => { Prefs.set('skipBattle', !p.skipBattle); Sfx.play('tap'); render(); })),
      h('h2', null, L('소리')),
      h('div', { class: 'panel stack' },
        switchRow('sound', L('효과음'), null, Sfx.isEnabled(), () => { Sfx.setEnabled(!Sfx.isEnabled()); Sfx.play('coin'); render(); }),
        settingRow(L('소리 크기'), null, h('span', { class: 'row volume' }, vol, h('span', { class: 'muted' }, `${p.volume}%`)))),
    ];
  }

  function backupSection() {
    if (!desktop) return h('p', { class: 'muted' }, L('자동 백업은 설치한 프로그램에서 쓸 수 있어요.'));
    const p = desktopPrefs || {};
    const pick = (action) => () => desktop.backupDir(action).then((next) => {
      if (!next) return;
      desktopPrefs = next;
      render();
      if (action === 'choose' && next.backupDir) backupNow(true);
    });
    const when = p.lastBackup ? new Date(p.lastBackup) : null;
    return [
      settingRow(L('자동 백업'), p.backupDir
        ? T('{0} 폴더에 날마다 파일 하나씩, 최근 14일 치를 남겨요.', p.backupDir)
        : L('폴더를 정해 두면 기록을 날마다 파일로 남겨요. 컴퓨터가 고장 나도 그 폴더만 있으면 돼요.'),
      h('span', { class: 'row fit' },
        h('button', { class: 'btn ghost fit', 'data-k': 'backup-choose', onclick: pick('choose') }, p.backupDir ? L('폴더 바꾸기') : L('폴더 고르기')),
        p.backupDir && h('button', { class: 'btn ghost fit', 'data-k': 'backup-clear', onclick: pick('clear') }, L('끄기')))),
      p.backupDir && h('div', { class: 'setting' },
        h('span', { class: 'grow muted' }, when ? T('마지막 백업: {0} {1}', shortDate(Rules.dayKey(when, 0)), `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`) : L('아직 백업한 적이 없어요.')),
        h('button', { class: 'btn ghost fit', 'data-k': 'backup-now', onclick: () => backupNow(true) }, L('지금 백업'))),
    ];
  }

  const FEEDBACK_URL = 'https://github.com/euchxn/life-rpg/issues';
  function aboutSection() {
    const version = desktopPrefs && desktopPrefs.version ? desktopPrefs.version : null;
    return [
      h('h2', null, L('정보')),
      h('div', { class: 'panel stack' },
        settingRow('Life RPG', version ? T('버전 {0}', version) : L('브라우저에서 여는 중'),
          desktop && desktop.checkUpdate && (update ? updateButton('update-about')
            : h('button', { class: 'btn ghost fit', 'data-k': 'update-check', onclick: () => checkUpdate(true) }, L('새 버전 확인')))),
        desktop && desktop.checkUpdate && update && h('p', { class: 'muted' }, T('새 버전 {0}이 나왔어요. 기록은 그대로 두고 프로그램만 바뀌어요.', update.version)),
        desktop && desktop.checkUpdate && switchRow('auto-update', L('자동 업데이트'), L('새 버전이 나오면 알려 줘요. 설치는 업데이트 버튼을 눌렀을 때만 해요. 기록은 어디로도 보내지 않아요.'), Prefs.get().autoUpdate,
          () => { Prefs.set('autoUpdate', !Prefs.get().autoUpdate); Sfx.play('tap'); render(); }),
        settingRow(L('의견 보내기'), L('불편한 점이나 바라는 점을 알려 주세요. 브라우저에서 GitHub 페이지가 열려요.'),
          desktop
            ? h('button', { class: 'btn ghost fit', 'data-k': 'feedback', onclick: () => desktop.openFeedback() }, L('열기'))
            : h('a', { class: 'btn ghost fit', href: FEEDBACK_URL, target: '_blank', rel: 'noopener noreferrer' }, L('열기'))),
        h('div', { class: 'setting' }, h('div', { class: 'grow' },
          h('b', null, L('만든 재료')),
          h('small', { class: 'muted block' }, L('테마 색: Catppuccin, Everforest, Gruvbox, Nord (MIT 라이선스)')),
          h('small', { class: 'muted block' }, L('글꼴: Pretendard, Galmuri (SIL 오픈 폰트 라이선스)')),
          h('small', { class: 'muted block' }, L('프로그램 틀: Tauri (MIT · Apache 2.0)'))))),
    ];
  }

  function settingsPage() {
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none', onchange: (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; } });
    const lang = h('select', { 'aria-label': 'Language / 언어', 'data-k': 'lang', onchange: (e) => setLanguage(e.target.value) },
      I18n.LANGS.map((l) => h('option', { value: l.id, selected: l.id === I18n.lang() }, l.label)));
    return [
      pageHead(L('설정'), L('언어, 내 페이스, 화면, 소리, 알림, 데이터.')),
      h('h2', null, 'Language / 언어'),
      h('div', { class: 'panel stack' }, settingRow('Language / 언어', L('바꾸면 화면이 한 번 새로 열려요. 기록은 그대로예요.'), lang)),
      paceSection(),
      lookSection(),
      desktopSection(),
      h('h2', null, L('데이터')),
      h('div', { class: 'panel stack' },
        h('p', { class: 'muted' }, L('기록은 이 기기에만 저장돼요. 기기를 바꾸기 전에 내보내 두세요.')),
        backupSection(),
        h('button', { class: 'btn ghost', 'data-k': 'export', onclick: exportData }, L('내보내기')),
        h('button', { class: 'btn ghost', 'data-k': 'import', onclick: () => file.click() }, L('가져오기')),
        file,
        h('button', {
          class: 'btn danger',
          onclick: () => confirmBox(L('모든 기록을 지우고 처음부터 시작할까요? 되돌릴 수 없어요.'), L('초기화'), () => {
            store.removeItem(Storage_.KEY);
            state = null;
            tab = 'home';
            notices = [];
            journalDraft = null;
            render();
          }),
        }, L('전체 초기화'))),
      aboutSection(),
    ];
  }

  // ---------- 내 프로필 (왼쪽 아래 이름 칸으로 연다) ----------
  function renameForm() {
    const input = h('input', { type: 'text', maxlength: '12', value: state.name, 'aria-label': L('캐릭터 이름'), 'data-k': 'rename-input', autocomplete: 'off' });
    return h('form', {
      class: 'row rename',
      onsubmit: (e) => {
        e.preventDefault();
        if (!Rules.rename(state, input.value)) { toast(L('이름을 1~12자로 적어 주세요')); return; }
        renaming = false;
        commit();
        toast(L('이름을 바꿨어요'));
      },
    }, input, h('button', { class: 'btn', type: 'submit' }, L('저장')), h('button', { class: 'btn ghost', type: 'button', onclick: () => { renaming = false; render(); } }, L('취소')));
  }

  function profilePage() {
    const lv = Rules.levelInfo(state.totalXp);
    const first = Object.keys(state.history).sort()[0] || state.today.dayKey;
    const days = Rules.dayDiff(first, state.today.dayKey) + 1;
    const f = Rules.fieldInfo(state);
    const b = Rules.bonuses(state, { stat: null });
    const bonus = [b.xpPct ? `EXP +${b.xpPct}%` : '', b.goldPct ? T('골드 +{0}%', b.goldPct) : ''].filter(Boolean).join(' · ');
    const total = (value, label) => h('div', { class: 'panel' }, h('b', null, value), h('span', null, label));
    return [
      pageHead(L('내 프로필'), T('{0}에 모험을 시작했어요. 오늘로 {1}일째예요.', dateLabel(first), days)),
      h('section', { class: 'panel profile' },
        h('div', { class: 'portrait' }, Sprites.heroEl(8, heroLook())),
        h('div', { class: 'grow' },
          renaming ? renameForm() : h('div', { class: 'profile-name' }, h('span', null, state.name), ' ',
            h('button', { class: 'mini', 'data-k': 'rename', onclick: () => { renaming = true; render(); } }, L('이름 바꾸기'))),
          h('div', { class: 'hero-title' }, `LV.${String(lv.level).padStart(2, '0')} · ${Rules.title(state)}`),
          h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': lv.needed, 'aria-valuenow': lv.into, 'aria-label': L('경험치') },
            h('i', { style: `width:${(lv.into / lv.needed) * 100}%` })),
          h('div', { class: 'bar-label' }, h('span', null, T('다음 레벨까지 {0} XP', lv.needed - lv.into)), h('span', null, `${lv.into} / ${lv.needed}`)),
          h('p', { class: 'muted', style: 'margin-top:10px' }, state.job
            ? T('직업 {0} · {1} 퀘스트 EXP +{2}%', QuestData.JOBS[state.job], statOf(state.job).label, Rules.JOB_XP_PCT)
            : T('직업은 한 스탯이 {0}이 되면 열려요.', Rules.JOB_MIN_STAT)))),
      statsCard(),
      h('section', { class: 'panel' },
        h('div', { class: 'card-head' }, h('h2', null, L('입고 있는 장비')), h('span', { class: 'label' }, bonus || L('보너스 없음'))),
        ItemData.SLOTS.map((slot) => {
          const it = ItemData.byId(state.equipped[slot.id]);
          return h('div', { class: 'list-item' },
            h('span', { class: 'mon' }, it ? itemIcon(it, 2) : ''),
            h('span', { class: 'grow' }, it ? it.name : L('비어 있음'), h('small', { class: 'muted block' }, slot.label)),
            it && h('span', { class: 'muted' }, ItemData.bonusText(it)));
        }),
        h('button', { class: 'btn ghost', style: 'margin-top:12px', onclick: () => goTab('gear') }, L('장비 바꾸러 가기'))),
      h('h2', null, L('지금까지')),
      h('div', { class: 'totals' },
        total(state.totalDone, L('끝낸 퀘스트')),
        total(state.kills, L('잡은 몬스터')),
        total(Rules.currentStreak(state), L('지금 연속 (일)')),
        total(state.bestStreak, L('최장 연속 (일)')),
        total(state.bossesDefeated, L('잡은 주간 보스')),
        total(T('{0}구역', f.zone), f.zoneName),
        total(`${state.gold} G`, L('가진 골드')),
        total(`${state.inventory.length} / ${ItemData.ITEMS.length}`, L('모은 장비'))),
    ];
  }

  // ---------- 전체 ----------
  const PAGES = [
    { id: 'settings', label: L('설정'), view: settingsPage },
    { id: 'profile', label: L('내 프로필'), view: profilePage },
  ];
  const TABS = [
    { id: 'home', label: L('대시보드'), short: L('홈'), icon: 'hero', view: homeTab },
    { id: 'today', label: L('오늘의 퀘스트'), short: L('오늘'), icon: 'scroll', view: todayTab },
    { id: 'battle', label: L('몬스터 전투'), short: L('전투'), icon: 'sword', view: battleTab },
    { id: 'main', label: L('주간 보스'), short: L('보스'), icon: 'skull', view: mainTab },
    { id: 'gear', label: L('장비'), short: L('장비'), icon: 'armor', view: gearTab },
    { id: 'shop', label: L('상점'), short: L('상점'), icon: 'coin', view: shopTab },
    { id: 'log', label: L('모험 기록'), short: L('기록'), icon: 'flame', view: logTab },
  ];

  function render() {
    if (recovery) { renderRecovery(); return; }
    if (!state) { renderIntro(); return; }
    const current = TABS.find((t) => t.id === tab) || PAGES.find((t) => t.id === tab) || TABS[0];
    const active = document.activeElement;
    const focusKey = active && app.contains(active) ? active.getAttribute('data-k') : null;
    renderApp(current);
    if (focusKey) {
      const again = [...app.querySelectorAll('[data-k]')].find((n) => n.getAttribute('data-k') === focusKey);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }
    if (!attacking && overlayRoot.childElementCount === 0) {
      const pending = Rules.reviewPending(state);
      if (pending) showReview(pending);
    }
  }

  // 설치한 프로그램에서는 상단 바가 창 제목 줄이다: 빈 곳을 잡고 끌면 창이 움직이고, 오른쪽에 창 버튼이 있다.
  const winApi = desktop && desktop.win;
  const winDrag = winApi ? {
    onmousedown: (e) => { if (e.button === 0 && e.detail === 1 && !e.target.closest('button, select, input')) winApi.drag(); },
    ondblclick: (e) => { if (!e.target.closest('button, select, input')) winApi.toggleMaximize(); },
  } : {};
  function winControls() {
    return winApi && h('span', { class: 'win-controls' },
      h('button', { class: 'win-btn', 'data-k': 'win-min', 'aria-label': L('최소화'), title: L('최소화'), onclick: () => winApi.minimize() }, h('i', { class: 'wi-min', 'aria-hidden': 'true' })),
      h('button', { class: 'win-btn', 'data-k': 'win-max', 'aria-label': L('최대화'), title: L('최대화'), onclick: () => winApi.toggleMaximize() }, h('i', { class: 'wi-max', 'aria-hidden': 'true' })),
      h('button', { class: 'win-btn close', 'data-k': 'win-close', 'aria-label': L('닫기'), title: L('닫기'), onclick: () => winApi.close() }, h('i', { class: 'wi-close', 'aria-hidden': 'true' })));
  }
  // 상단 바가 없는 화면(첫 실행, 기록을 읽지 못했을 때)에 두는 빈 제목 줄
  const winBar = () => winApi && h('div', { class: 'winbar', ...winDrag }, winControls());

  // 옆 메뉴 접기: 접어 두면 아이콘만 남고, 그 위에 마우스를 올린 동안만 펼쳐진다
  function toggleSide() {
    Prefs.set('sideOpen', !Prefs.get().sideOpen);
    sidePeek = false;
    Sfx.play('tap');
    render();
  }
  function peekSide(on, el) {
    if (Prefs.get().sideOpen || sidePeek === on) return;
    sidePeek = on;
    (el || app.querySelector('.side')).classList.toggle('peek', on);
  }

  function renderApp(current) {
    const level = levelNow();
    const sideOpen = Prefs.get().sideOpen;
    app.replaceChildren(
      h('header', { class: 'topbar' + (winApi ? ' has-win' : ''), ...winDrag },
        h('button', {
          class: 'side-toggle', 'data-k': 'side-toggle', 'aria-expanded': String(sideOpen),
          'aria-label': sideOpen ? L('메뉴 접기') : L('메뉴 펴기'), title: sideOpen ? L('메뉴 접기') : L('메뉴 펴기'), onclick: toggleSide,
        }, h('i', { 'aria-hidden': 'true' })),
        h('span', { class: 'logo' }, Sprites.el('sword', 2)),
        h('span', { class: 'brand' }, 'Life RPG'),
        h('span', { class: 'label' }, 'DAILY QUEST'),
        h('span', { class: 'chip' }, `LV.${String(level).padStart(2, '0')}`),
        h('span', { class: 'chip' }, Sprites.el('sword', 1), T('공격권 {0}', state.tickets)),
        h('span', { class: 'chip gold' }, coin(1), `${state.gold} G`),
        focusChip(),
        winControls()),
      h('div', { class: 'shell' + (sideOpen ? '' : ' side-closed') },
        h('aside', {
          class: 'side' + (!sideOpen && sidePeek ? ' peek' : ''),
          onmouseenter: (e) => peekSide(true, e.currentTarget),
          onmouseleave: (e) => peekSide(false, e.currentTarget),
        },
          h('div', { class: 'label side-label' }, L('모험 메뉴')),
          h('div', { class: 'side-foot' },
            h('button', {
              class: 'tab side-settings' + (tab === 'settings' ? ' on' : ''), 'data-k': 'tsettings',
              'aria-label': L('설정'), 'aria-current': tab === 'settings' ? 'page' : null, onclick: () => goTab('settings'),
            }, h('b', { 'aria-hidden': 'true' }, '⚙'), h('span', { class: 'tab-long' }, L('설정')), h('i', { class: 'tab-dot' })),
            heroCard()),
          h('nav', { class: 'tabs', 'aria-label': L('메뉴') },
            h('div', { class: 'tabs-inner' }, TABS.map((t, i) =>
              h('button', {
                class: 'tab' + (t.id === tab ? ' on' : ''),
                'data-k': 't' + t.id,
                'aria-current': t.id === tab ? 'page' : null,
                'aria-keyshortcuts': String(i + 1),
                'aria-label': t.label,
                onclick: () => goTab(t.id),
              },
              h('b', null, Sprites.el(t.icon, 2)),
              h('span', { class: 'tab-long' }, t.label),
              h('span', { class: 'tab-short' }, t.short),
              h('i', { class: 'tab-dot' }),
              h('kbd', { 'aria-hidden': 'true' }, i + 1)))))),
        h('main', { class: tab === 'home' || tab === 'today' || tab === 'battle' ? '' : 'narrow', onmouseenter: () => peekSide(false) }, current.view()))
    );
  }

  function goTab(id) {
    if (tab !== id) Sfx.play('tap');
    tab = id;
    editingReward = null;
    splitting = null;
    render();
    window.scrollTo(0, 0);
  }

  // 숫자 키 1~7로 탭 이동 (글자를 입력하는 중이거나 창이 떠 있을 때는 제외)
  document.addEventListener('keydown', (e) => {
    if (!state || recovery || e.ctrlKey || e.altKey || e.metaKey) return;
    if (overlayRoot.firstChild !== null) return;
    const el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
    const i = ['1', '2', '3', '4', '5', '6', '7'].indexOf(e.key);
    if (i >= 0) goTab(TABS[i].id);
  });

  // 창을 열어 둔 채 날이 바뀐 경우 (전투 중에는 끝난 뒤에 확인한다)
  function checkNewDay() {
    if (state && !document.hidden && overlayRoot.firstChild === null && beginDay()) commit();
  }
  document.addEventListener('visibilitychange', checkNewDay);
  window.addEventListener('focus', checkNewDay);
  setInterval(checkNewDay, 30000);

  if (state) {
    beginDay();
    commit();
  } else render();
  if (desktop) {
    desktop.getPrefs().then((p) => {
      if (!p) return;
      desktopPrefs = p;
      // 데스크톱 쪽(구석 아이콘 메뉴, 창 제목 줄 색)도 지금 언어와 테마에 맞춘다
      if (p.lang !== Prefs.get().lang) desktop.setPref('lang', Prefs.get().lang);
      if (p.theme !== Prefs.get().theme) desktop.setPref('theme', Prefs.get().theme);
      if (state) { render(); syncDesktop(); }
      if (Prefs.get().autoUpdate) checkUpdate(false);
    });
    setInterval(() => { if (Prefs.get().autoUpdate && !update) checkUpdate(false); }, 6 * 3600 * 1000);
  }
  // 예전(Electron) 버전에서 넘어온 경우: 기록이 없을 때 한 번만 예전 기록을 찾아 옮겨 온다.
  const LEGACY_FLAG = 'life-rpg-legacy-checked';
  if (desktop && desktop.legacy && !state && !recovery && !storeBlocked && !store.getItem(LEGACY_FLAG)) {
    desktop.legacy().then((old) => {
      store.setItem(LEGACY_FLAG, '1');
      if (!old || typeof old.state !== 'string' || state) return;
      try {
        Storage_.parseImport(old.state); // 읽을 수 있는 기록인지 먼저 확인한다
      } catch (e) {
        return;
      }
      store.setItem(Storage_.KEY, old.state);
      if (typeof old.ui === 'string') store.setItem('life-rpg-ui', old.ui);
      window.location.reload();
    });
  }
  if (storeBlocked) {
    document.body.prepend(h('div', { class: 'notice', role: 'alert', style: 'margin:12px auto;max-width:620px' },
      L('이 브라우저 설정에서는 기록을 저장할 수 없어요. 창을 닫으면 기록이 사라지니, 다른 브라우저로 열거나 기록 탭에서 내보내 두세요.')));
  }
})();
