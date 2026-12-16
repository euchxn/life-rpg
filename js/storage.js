// 저장·불러오기·가져오기 검증
(function () {
  const KEY = 'life-rpg-v1';
  const STAT_IDS = ['body', 'mind', 'skill', 'life', 'social'];
  const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
  const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

  const isStr = (s) => typeof s === 'string';
  const isBool = (b) => typeof b === 'boolean';
  const isClock = (v) => isStr(v) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const isDayKey = (v) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const isPace = (p) =>
    isObj(p) && Number.isInteger(p.dayStart) && p.dayStart >= 0 && p.dayStart <= 12 &&
    Number.isInteger(p.picks) && p.picks >= 1 && p.picks <= 5 &&
    Array.isArray(p.skip) && p.skip.length < STAT_IDS.length && p.skip.every((id) => STAT_IDS.includes(id));
  const okMinutes = (q) => !('minutes' in q) || (Number.isInteger(q.minutes) && q.minutes >= 1 && q.minutes <= 600);
  const isQuest = (q) =>
    isObj(q) && isStr(q.id) && isStr(q.title) && STAT_IDS.includes(q.stat) && [0, 1, 2, 3].includes(q.diff) && okMinutes(q);
  const isDoneEntry = (q) => isObj(q) && isStr(q.title) && STAT_IDS.includes(q.stat) && ['pick', 'todo', 'routine'].includes(q.kind) && (!('from' in q) || isStr(q.from));
  const isDay = (d) =>
    isObj(d) && Array.isArray(d.done) && d.done.every(isDoneEntry) && Number.isInteger(d.total) && d.total >= 0 &&
    (!('kills' in d) || (Number.isInteger(d.kills) && d.kills >= 0));
  const isTodayQuest = (q) =>
    isQuest(q) && ['pick', 'todo', 'routine'].includes(q.kind) && isBool(q.done) && isBool(q.rerolled) && isNum(q.bonus) && q.bonus >= 0 &&
    isNum(q.gotXp) && q.gotXp >= 0 && isNum(q.gotGold) && q.gotGold >= 0 && isBool(q.dropRolled) &&
    (!('from' in q) || (isObj(q.from) && isStr(q.from.title) && [0, 1, 2, 3].includes(q.from.diff) && okMinutes(q.from)));
  const isFocus = (f) =>
    isObj(f) && isStr(f.questId) && isNum(f.total) && f.total > 0 && isNum(f.left) && f.left >= 0 && (f.endsAt === null || isNum(f.endsAt));
  const isLeftover = (q) => isObj(q) && isStr(q.title) && STAT_IDS.includes(q.stat) && [0, 1, 2, 3].includes(q.diff) && okMinutes(q);
  const isCount = (n) => Number.isInteger(n) && n >= 0;
  const isSlot = (v) => v === null || isStr(v);
  const isReward = (r) => isObj(r) && isStr(r.id) && isStr(r.title) && Number.isInteger(r.price) && r.price >= 1;
  const isPurchase = (p) => isObj(p) && isStr(p.dayKey) && isStr(p.title) && isNum(p.price);
  const isStep = (s) => isObj(s) && isStr(s.text) && isBool(s.done);
  const MAX_XP = 1e9;

  function validate(o) {
    return validateTop(o) && validateDeep(o);
  }

  function validateDeep(o) {
    if (o.totalXp > MAX_XP || o.gold > MAX_XP) return false;
    if (!Object.values(o.history).every((v) => isNum(v) && v >= 0)) return false;
    if (o.today !== null) {
      const t = o.today;
      if (!isStr(t.dayKey) || !isBool(t.comebackPending) || !t.quests.every(isTodayQuest)) return false;
      if (!isNum(o.history[t.dayKey])) return false;
      if (!Number.isInteger(t.kills) || t.kills < 0) return false;
      if (!isBool(t.planned) || !isBool(t.journalRewarded) || !Array.isArray(t.leftover) || !t.leftover.every(isLeftover)) return false;
    }
    if (o.boss !== null) {
      const b = o.boss;
      if (!isStr(b.weekKey) || !isStr(b.title) || !isBool(b.defeated) || b.steps.length < 1 || !b.steps.every(isStep)) return false;
    }
    return (
      o.customQuests.every(isQuest) &&
      o.shop.every(isReward) &&
      o.purchases.every(isPurchase) &&
      isNum(o.bestStreak) && isNum(o.totalDone) && isNum(o.bossesDefeated) &&
      Array.isArray(o.inventory) && o.inventory.every(isStr) &&
      isObj(o.equipped) && ['weapon', 'armor', 'charm'].every((k) => k in o.equipped && isSlot(o.equipped[k])) &&
      (o.job === null || STAT_IDS.includes(o.job)) &&
      Array.isArray(o.routines) && o.routines.every((q) => isQuest(q) && (!('at' in q) || isClock(q.at))) &&
      isObj(o.journal) && Object.values(o.journal).every(isStr) &&
      isObj(o.pickHistory) && Object.values(o.pickHistory).every((v) => isNum(v) && v >= 0) &&
      isCount(o.tickets) && isCount(o.kills) &&
      isObj(o.field) && isCount(o.field.index) && isNum(o.field.hp) && o.field.hp > 0 &&
      Array.isArray(o.battleLog) && o.battleLog.every(isStr) &&
      isObj(o.days) && Object.values(o.days).every(isDay) &&
      (o.reviewSeen === null || isStr(o.reviewSeen)) &&
      (o.remindAt === null || isClock(o.remindAt)) &&
      isPace(o.pace) &&
      (o.focus === null || isFocus(o.focus)) &&
      Array.isArray(o.rests) && o.rests.every((r) => isObj(r) && isDayKey(r.from) && isDayKey(r.to))
    );
  }

  function validateTop(o) {
    return (
      isObj(o) &&
      o.version === CURRENT_VERSION &&
      typeof o.name === 'string' &&
      typeof o.mainQuest === 'string' &&
      isNum(o.totalXp) && o.totalXp >= 0 &&
      isNum(o.gold) && o.gold >= 0 &&
      isObj(o.statPoints) && STAT_IDS.every((k) => isNum(o.statPoints[k])) &&
      [1, 2, 3].includes(o.tier) &&
      typeof o.tierSince === 'string' &&
      isObj(o.history) &&
      (o.today === null || (isObj(o.today) && Array.isArray(o.today.quests))) &&
      (o.boss === null || (isObj(o.boss) && Array.isArray(o.boss.steps))) &&
      Array.isArray(o.shop) &&
      Array.isArray(o.customQuests) &&
      Array.isArray(o.purchases) &&
      isNum(o.nextId)
    );
  }

  // 저장 구조가 바뀌면 CURRENT_VERSION을 올리고, 여기에 "옛 버전 → 다음 버전" 함수를 추가한다.
  // 예: MIGRATIONS[1] = (s) => ({ ...s, version: 2, newField: 0 });
  // validate()와 Rules.newState()의 version도 함께 맞춘다.
  const CURRENT_VERSION = 9;
  const MIGRATIONS = {
    // 1 → 2 (0.3): 장비와 직업. 오늘 이미 깬 퀘스트는 받은 보상을 기본값으로 적어 둔다.
    1: (s) => {
      const base = [5, 20, 30, 45];
      const today = isObj(s.today) && Array.isArray(s.today.quests)
        ? {
          ...s.today,
          quests: s.today.quests.map((q) => {
            const got = isObj(q) && q.done ? base[q.diff] || 0 : 0;
            return { ...q, gotXp: got, gotGold: got, dropRolled: !!(isObj(q) && q.done) };
          }),
        }
        : s.today;
      return { ...s, version: 2, today, inventory: ['w1'], equipped: { weapon: 'w1', armor: null, charm: null }, job: null };
    },
    // 2 → 3 (0.4): 오늘 할 일, 고정 몬스터, 일기. 그때까지의 퀘스트는 모두 추천 몬스터였다.
    2: (s) => {
      const today = isObj(s.today) && Array.isArray(s.today.quests)
        ? {
          ...s.today,
          quests: s.today.quests.map((q) => (isObj(q) ? { ...q, kind: 'pick' } : q)),
          planned: true,
          leftover: [],
          journalRewarded: false,
        }
        : s.today;
      return { ...s, version: 3, today, routines: [], journal: {}, pickHistory: isObj(s.history) ? { ...s.history } : {} };
    },
    // 3 → 4 (0.6): 공격권과 필드 몬스터. 바로 한 번 써 볼 수 있게 공격권 1개를 준다.
    3: (s) => ({ ...s, version: 4, tickets: 1, kills: 0, field: { index: 0, hp: 80 }, battleLog: [] }),
    // 4 → 5 (0.7): 날짜별로 끝낸 퀘스트 기록. 지난 날은 개수만 알고 있으므로 비워서 시작한다.
    4: (s) => ({ ...s, version: 5, days: {} }),
    // 5 → 6 (0.8): 주간 돌아보기. 날마다 잡은 몬스터 수를 세기 시작한다.
    5: (s) => ({ ...s, version: 6, reviewSeen: null, today: isObj(s.today) ? { ...s.today, kills: 0 } : s.today }),
    // 6 → 7 (0.9): 알림 시각. 꺼진 채로 시작한다.
    6: (s) => ({ ...s, version: 7, remindAt: null }),
    // 7 → 8 (0.11): 내 페이스(하루 시작 시각, 추천 개수, 뺀 스탯)와 쉬는 기간. 예전과 같은 값으로 시작한다.
    7: (s) => ({ ...s, version: 8, pace: { dayStart: 4, picks: 3, skip: [] }, rests: [] }),
    // 8 → 9 (0.17): 집중 타이머. 작게 쪼갠 표시(from)는 있을 때만 붙는다.
    8: (s) => ({ ...s, version: 9, focus: null }),
  };

  function migrate(obj, migrations = MIGRATIONS, current = CURRENT_VERSION) {
    let o = obj;
    while (isObj(o) && Number.isInteger(o.version) && o.version >= 1 && o.version < current) {
      const step = migrations[o.version];
      if (!step) return null;
      o = step(o);
    }
    return isObj(o) && o.version === current ? o : null;
  }

  // 글자를 읽어 { status, state }로 돌려준다. status: 'ok' | 'corrupt' | 'newer'
  function parse(text) {
    let o;
    try {
      o = JSON.parse(text);
    } catch (e) {
      return { status: 'corrupt', state: null };
    }
    if (isObj(o) && Number.isInteger(o.version) && o.version > CURRENT_VERSION) return { status: 'newer', state: null };
    let m = null;
    try {
      m = migrate(o);
    } catch (e) {
      m = null;
    }
    return m && validate(m) ? { status: 'ok', state: m } : { status: 'corrupt', state: null };
  }

  // status: 'empty' | 'ok' | 'corrupt' | 'newer'. raw는 저장되어 있던 원문.
  function read(store) {
    let raw = null;
    try {
      raw = store.getItem(KEY);
    } catch (e) {
      return { status: 'empty', state: null, raw: null };
    }
    if (raw === null) return { status: 'empty', state: null, raw: null };
    return { ...parse(raw), raw };
  }

  function load(store) {
    return read(store).state;
  }

  function save(store, state) {
    store.setItem(KEY, JSON.stringify(state));
  }

  function parseImport(text) {
    const r = parse(text);
    if (r.status === 'newer') throw new Error('더 새 버전의 Life RPG에서 만든 파일이에요');
    if (r.status !== 'ok') throw new Error('올바른 Life RPG 파일이 아니에요');
    return r.state;
  }

  const api = { KEY, CURRENT_VERSION, validate, migrate, read, load, save, parseImport };
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.Storage_ = api;
})();
