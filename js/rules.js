// 게임 규칙 (순수 함수). 현재 시각과 난수는 인자로 받는다.
(function () {
  const QuestData = typeof module !== 'undefined' ? require('./quests.js') : globalThis.QuestData;
  const ItemData = typeof module !== 'undefined' ? require('./items.js') : globalThis.ItemData;
  const I18n = typeof module !== 'undefined' ? require('./i18n.js') : globalThis.I18n;
  const T = I18n.t; // 기록에 남는 문장(전투 로그, 알림)은 만들 때의 언어로 적힌다

  const XP_BY_DIFF = [5, 20, 30, 45];
  const DAY_START_HOUR = 4;
  const COMEBACK_BONUS = 30;
  const BOSS_REWARD = 100;
  const JOB_MIN_STAT = 3; // 스탯 값이 이만큼 되면 직업이 열린다
  const JOB_XP_PCT = 10; // 직업 스탯의 퀘스트에 붙는 EXP 보너스
  const MAX_TODOS = 10; // 하루에 적을 수 있는 할 일
  const MAX_ROUTINES = 8; // 고정 몬스터
  const JOURNAL_XP = 10; // 하루 마무리 일기 (하루 한 번)
  const JOURNAL_MAX = 300;
  const BASE_DAMAGE = 40; // 공격권 한 장의 기본 피해
  const KILL_XP = 30;
  const KILL_GOLD = 20;
  const KILL_DROP_CHANCE = 0.5;
  const ZONE_SIZE = 5; // 구역 하나에 몬스터 네 마리 + 구역 보스
  const isZoneBoss = (index) => index % ZONE_SIZE === ZONE_SIZE - 1;
  const fieldMax = (index) => {
    const base = Math.min(80 + 20 * index, 240);
    return isZoneBoss(index) ? Math.round(base * 1.5) : base;
  };
  const RANKS = [[10, '전설의 '], [6, '정예 '], [3, ''], [1, '견습 ']]; // 레벨 등급
  const STAT_IDS = QuestData.STATS.map((s) => s.id);

  // ---------- 날짜 ----------
  const pad = (n) => String(n).padStart(2, '0');
  // hour: 하루가 바뀌는 시각 (설정에서 바꿀 수 있다. 기본은 새벽 4시)
  function dayKey(date, hour) {
    const d = new Date(date.getTime() - (hour === undefined ? DAY_START_HOUR : hour) * 3600 * 1000);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function keyToUtc(key) {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  function addDays(key, n) {
    const d = new Date(keyToUtc(key) + n * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  function dayDiff(a, b) {
    return Math.round((keyToUtc(b) - keyToUtc(a)) / 86400000);
  }
  function weekKey(date, hour) {
    const key = dayKey(date, hour);
    const dow = new Date(keyToUtc(key)).getUTCDay(); // 0 = 일
    return addDays(key, -((dow + 6) % 7));
  }

  // ---------- 레벨·스탯 ----------
  function levelInfo(totalXp) {
    let level = 1;
    let into = totalXp;
    let needed = 100;
    while (into >= needed) {
      into -= needed;
      level += 1;
      needed = 100 + (level - 1) * 50;
    }
    return { level, into, needed };
  }
  const statValue = (points) => 1 + Math.floor(points / 5);

  function newState(name, mainQuest, now) {
    return {
      version: 9,
      name,
      mainQuest: mainQuest || '',
      totalXp: 0,
      gold: 0,
      statPoints: { body: 0, mind: 0, skill: 0, life: 0, social: 0 },
      tier: 1,
      tierSince: dayKey(now),
      today: null,
      history: {},
      bestStreak: 0,
      totalDone: 0,
      bossesDefeated: 0,
      boss: null,
      customQuests: [],
      shop: [
        { id: 'r1', title: '게임 1시간', price: 50 },
        { id: 'r2', title: '유튜브 30분', price: 30 },
        { id: 'r3', title: '배달 음식', price: 150 },
      ],
      purchases: [],
      nextId: 4,
      inventory: ['w1'],
      equipped: { weapon: 'w1', armor: null, charm: null },
      job: null,
      routines: [],
      journal: {},
      pickHistory: {},
      tickets: 1,
      kills: 0,
      field: { index: 0, hp: fieldMax(0) },
      battleLog: [],
      days: {},
      reviewSeen: null,
      remindAt: null,
      pace: { dayStart: DAY_START_HOUR, picks: 3, skip: [] },
      rests: [],
      focus: null,
    };
  }

  // ---------- 오늘의 퀘스트 ----------
  // 추천에서 빼 둔 스탯의 퀘스트는 나오지 않는다
  const pool = (state) => QuestData.POOL.concat(state.customQuests).filter((q) => !state.pace.skip.includes(q.stat));
  const pick = (list, rng) => list[Math.floor(rng() * list.length)];

  // minutes: 본인이 직접 적은 시간 (없으면 크기별 기본 표시를 쓴다)
  const withMinutes = (q) => (Number.isInteger(q.minutes) ? { minutes: q.minutes } : {});
  const todayQuest = (q, kind) => ({
    id: q.id, title: q.title, stat: q.stat, diff: q.diff, ...withMinutes(q), kind,
    done: false, rerolled: false, bonus: 0, gotXp: 0, gotGold: 0, dropRolled: false,
  });
  const MAX_MINUTES = 600;
  const diffForMinutes = (m) => (m <= 5 ? 0 : m <= 15 ? 1 : m <= 40 ? 2 : 3);
  const MAX_DAYS = 400; // 날짜별 기록을 남겨 두는 날 수

  // 첫 번째는 가장 가벼운 것, 나머지는 지금 난이도에서 되도록 서로 다른 스탯으로.
  function pickQuests(questPool, tier, rng, count) {
    const want = count === undefined ? 3 : count;
    const out = [];
    const take = (list) => {
      const left = list.filter((q) => !out.includes(q));
      if (!left.length) return false;
      out.push(pick(left, rng));
      return true;
    };
    take(questPool.filter((q) => q.diff === 0));
    const mains = questPool.filter((q) => q.diff === tier);
    while (out.length < want) {
      const stats = out.slice(1).map((q) => q.stat);
      if (!take(mains.filter((q) => !stats.includes(q.stat))) && !take(mains) && !take(questPool)) break;
    }
    return out.slice(0, want);
  }

  function adjustTier(state, today) {
    // 추천 몬스터를 얼마나 잡았는지만 본다 (고정 몬스터와 할 일은 세지 않는다)
    const keys = Object.keys(state.pickHistory)
      .filter((k) => k >= state.tierSince && k < today)
      .sort();
    const last = (n) => keys.slice(-n).map((k) => state.pickHistory[k]);
    let change = 0;
    const picks = state.pace.picks;
    // 작게 쪼개서 한 날이 있으면 더 어렵게 하지 않는다 (힘들다는 뜻이니까)
    const shrunk = (k) => {
      const list = state.today && state.today.dayKey === k ? state.today.quests.filter((q) => q.done) : (state.days[k] || { done: [] }).done;
      return list.some((q) => q.kind === 'pick' && q.from);
    };
    if (keys.length >= 3 && last(3).every((c) => c >= picks) && !keys.slice(-3).some(shrunk) && state.tier < 3) change = 1;
    else if (keys.length >= 2 && last(2).every((c) => c < Math.min(2, picks)) && state.tier > 1) change = -1;
    if (change !== 0) {
      state.tier += change;
      state.tierSince = today;
    }
    return change;
  }

  function lastActiveDay(state) {
    const keys = Object.keys(state.history).filter((k) => state.history[k] >= 1).sort();
    return keys.length ? keys[keys.length - 1] : null;
  }

  function startDay(state, now, rng) {
    const today = dayKey(now, state.pace.dayStart);
    if (state.today && today <= state.today.dayKey) return { newDay: false, tierChange: 0, comeback: false };

    const tierChange = adjustTier(state, today);
    const lastActive = lastActiveDay(state);
    const comeback = lastActive !== null && dayDiff(lastActive, today) >= 3;

    // 어제 적고 못 한 할 일은 "남은 것"으로만 보여 준다. 다시 넣을지는 본인이 고른다.
    const leftover = state.today
      ? state.today.quests.filter((q) => q.kind === 'todo' && !q.done).map((q) => { const o = q.from || q; return { title: o.title, stat: q.stat, diff: o.diff, ...withMinutes(o) }; })
      : [];
    // 지나간 날에 끝낸 퀘스트를 날짜별 기록으로 남긴다
    if (state.today) {
      state.days[state.today.dayKey] = {
        done: state.today.quests.filter((q) => q.done).map((q) => ({ title: q.title, stat: q.stat, kind: q.kind, ...(q.from ? { from: q.from.title } : {}) })),
        total: state.today.quests.length,
        kills: state.today.kills,
      };
      const keys = Object.keys(state.days).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_DAYS))) delete state.days[k];
    }
    state.today = {
      dayKey: today,
      quests: pickQuests(pool(state), state.tier, rng, state.pace.picks).map((q) => todayQuest(q, 'pick'))
        .concat(state.routines.map((q) => todayQuest(q, 'routine'))),
      comebackPending: comeback,
      planned: false,
      leftover,
      journalRewarded: false,
      kills: 0,
    };
    state.focus = null;
    state.history[today] = 0;
    state.pickHistory[today] = 0;

    if (state.boss && state.boss.defeated && state.boss.weekKey !== weekKey(now, state.pace.dayStart)) state.boss = null;
    return { newDay: true, tierChange, comeback };
  }

  function currentStreak(state) {
    let day = state.today.dayKey;
    if (!(state.history[day] >= 1)) day = addDays(day, -1);
    let n = 0;
    // 쉬는 기간으로 정해 둔 날은 세지도 끊지도 않고 건너뛴다
    while (state.history[day] >= 1 || isRestDay(state, day)) {
      if (state.history[day] >= 1) n += 1;
      day = addDays(day, -1);
    }
    return n;
  }

  // ---------- 장비·직업 ----------
  function bonuses(state, quest) {
    let xpPct = 0;
    let goldPct = 0;
    for (const id of Object.values(state.equipped)) {
      const item = id && ItemData.byId(id);
      if (item) { xpPct += item.xp; goldPct += item.gold; }
    }
    if (state.job && quest.stat === state.job) xpPct += JOB_XP_PCT;
    return { xpPct, goldPct };
  }

  // 가장 높은 스탯이 직업이 된다. 이미 직업이 있으면 다른 스탯이 확실히 앞설 때만 바뀐다.
  function updateJob(state) {
    let best = state.job;
    for (const id of STAT_IDS) {
      if (statValue(state.statPoints[id]) < JOB_MIN_STAT) continue;
      if (best === null || state.statPoints[id] > state.statPoints[best]) best = id;
    }
    if (best === state.job) return null;
    state.job = best;
    return best;
  }

  function title(state) {
    const level = levelInfo(state.totalXp).level;
    const rank = RANKS.find(([min]) => level >= min)[1];
    return T('{0}{1}', rank, state.job ? QuestData.JOBS[state.job] : '모험가');
  }

  // 안 가진 장비 하나를 얻는다. kind: 'monster'(chance 확률) | 'boss'(반드시, 희귀 이상)
  function rollDrop(state, kind, chance, rng) {
    let order;
    if (kind === 'boss') {
      order = rng() < 0.7 ? ['rare', 'epic'] : ['epic', 'rare'];
    } else {
      if (rng() >= chance) return null;
      const r = rng();
      order = r < 0.7 ? ['common', 'rare', 'epic'] : r < 0.95 ? ['rare', 'common', 'epic'] : ['epic', 'rare', 'common'];
    }
    for (const rarity of order) {
      const candidates = ItemData.ITEMS.filter((i) => i.rarity === rarity && !state.inventory.includes(i.id));
      if (candidates.length) {
        const item = pick(candidates, rng);
        state.inventory.push(item.id);
        return item;
      }
    }
    return null;
  }

  function equip(state, itemId) {
    const item = ItemData.byId(itemId);
    if (!item || !state.inventory.includes(itemId)) return false;
    state.equipped[item.slot] = itemId;
    return true;
  }
  function unequip(state, slot) {
    if (slot in state.equipped) state.equipped[slot] = null;
  }

  const ticketLine = (q) => T('"{0}" 완료로 공격권 1개를 얻었어요.', q.title);
  // 끝내면 EXP·골드와 공격권 1개를 받는다. 전리품은 필드 몬스터가 준다 (attack).
  function toggleQuest(state, questId) {
    const q = state.today.quests.find((x) => x.id === questId);
    const none = { ok: false, xp: 0, gold: 0, bonus: 0, ticket: 0, levelUp: false, statUp: null, drop: null, jobChange: null };
    if (!q) return none;
    const day = state.today.dayKey;

    if (q.done) {
      if (state.gold < q.gotGold) return { ...none, reason: '이미 쓴 골드라서 되돌릴 수 없어요' };
      if (state.tickets < 1) return { ...none, reason: '이미 쓴 공격권이라서 되돌릴 수 없어요' };
      const back = { ...none, ok: true, xp: -q.gotXp, gold: -q.gotGold, ticket: -1 };
      state.tickets -= 1;
      const line = state.battleLog.indexOf(ticketLine(q));
      if (line >= 0) state.battleLog.splice(line, 1);
      state.totalXp -= q.gotXp + q.bonus;
      state.gold -= q.gotGold;
      if (q.bonus > 0) state.today.comebackPending = true;
      q.bonus = 0;
      q.gotXp = 0;
      q.gotGold = 0;
      q.done = false;
      state.statPoints[q.stat] -= 1;
      state.totalDone -= 1;
      state.history[day] -= 1;
      if (q.kind === 'pick') state.pickHistory[day] -= 1;
      return back;
    }

    dropFocus(state, q.id);
    const base = XP_BY_DIFF[q.diff];
    const b = bonuses(state, q);
    const xp = Math.round((base * (100 + b.xpPct)) / 100);
    const gold = Math.round((base * (100 + b.goldPct)) / 100);
    const levelBefore = levelInfo(state.totalXp).level;
    const statBefore = statValue(state.statPoints[q.stat]);
    const bonus = state.today.comebackPending ? COMEBACK_BONUS : 0;
    state.today.comebackPending = false;
    q.bonus = bonus;
    q.gotXp = xp;
    q.gotGold = gold;
    q.done = true;
    state.totalXp += xp + bonus;
    state.gold += gold;
    state.statPoints[q.stat] += 1;
    state.totalDone += 1;
    state.history[day] += 1;
    if (q.kind === 'pick') state.pickHistory[day] += 1;
    state.bestStreak = Math.max(state.bestStreak, currentStreak(state));
    const jobChange = updateJob(state);
    state.tickets += 1;
    pushLog(state, ticketLine(q));
    return {
      ok: true,
      xp,
      gold,
      bonus,
      ticket: 1,
      levelUp: levelInfo(state.totalXp).level > levelBefore,
      statUp: statValue(state.statPoints[q.stat]) > statBefore ? q.stat : null,
      drop: null,
      jobChange,
    };
  }

  function rerollQuest(state, questId, rng) {
    const quests = state.today.quests;
    const i = quests.findIndex((x) => x.id === questId);
    if (i < 0 || quests[i].kind !== 'pick' || quests[i].done || quests[i].rerolled || quests[i].from) return false;
    const q = quests[i];
    const ids = new Set(quests.map((x) => x.id));
    let candidates = pool(state).filter((x) => x.diff === q.diff && !ids.has(x.id));
    if (i > 0) {
      const others = quests.filter((x, j) => j > 0 && j !== i && x.kind === 'pick').map((x) => x.stat);
      const distinct = candidates.filter((x) => !others.includes(x.stat));
      if (distinct.length) candidates = distinct;
    }
    if (!candidates.length) return false;
    // 전리품을 이미 굴린 자리는 퀘스트를 바꿔도 다시 굴리지 않는다
    quests[i] = { ...todayQuest(pick(candidates, rng), 'pick'), rerolled: true, dropRolled: q.dropRolled };
    return true;
  }

  const cleanTitle = (t) => {
    const s = typeof t === 'string' ? t.trim() : '';
    return s.length >= 1 && s.length <= 40 ? s : null;
  };

  // ---------- 작게 쪼개기 ----------
  // 하기 싫은 퀘스트를 2분짜리 첫 조각으로 바꾼다. 보상은 2분 크기지만 공격권은 똑같이 1개.
  // 원래 퀘스트는 from에 적어 두고, 끝내기 전에는 언제든 되돌릴 수 있다.
  const SMALL_MINUTES = 2;
  const questMinutes = (q) => (Number.isInteger(q.minutes) ? q.minutes : [2, 10, 30, 60][q.diff]);
  const canShrink = (q) => !q.done && !q.from && questMinutes(q) > SMALL_MINUTES;
  const smallTitle = (q) => {
    const known = QuestData.POOL.find((x) => x.id === q.id);
    return (known && known.small) || null;
  };
  // title을 주지 않으면 준비된 첫 조각을 쓴다 (본인이 적은 퀘스트에는 없으니 title이 필요하다)
  function shrinkQuest(state, id, title) {
    const q = state.today.quests.find((x) => x.id === id);
    if (!q || !canShrink(q)) return false;
    const t = title === undefined ? smallTitle(q) : cleanTitle(title);
    if (!t) return false;
    q.from = { title: q.title, diff: q.diff, ...withMinutes(q) };
    q.title = t;
    q.diff = 0;
    q.minutes = SMALL_MINUTES;
    dropFocus(state, id);
    return true;
  }
  function restoreQuest(state, id) {
    const q = state.today.quests.find((x) => x.id === id);
    if (!q || !q.from || q.done) return false;
    const { from } = q;
    delete q.from;
    delete q.minutes;
    Object.assign(q, from);
    dropFocus(state, id);
    return true;
  }

  // ---------- 집중 타이머 ----------
  // focus: { questId, total(초), left(멈췄을 때 남은 초), endsAt(가는 중이면 끝나는 시각 ms, 멈췄으면 null) }
  // 끝나는 시각으로 세기 때문에 프로그램을 껐다 켜도 이어진다. 그만둬도 잃는 것은 없다.
  const MAX_FOCUS_MINUTES = 60; // 더 긴 일은 나눠서
  function focusInfo(state, now) {
    const f = state.focus;
    const quest = f && state.today && state.today.quests.find((q) => q.id === f.questId && !q.done);
    if (!quest) return null;
    const left = f.endsAt === null ? f.left : Math.min(f.total, Math.max(0, Math.ceil((f.endsAt - now.getTime()) / 1000)));
    return { quest, total: f.total, left, running: f.endsAt !== null && left > 0, over: left === 0 };
  }
  function dropFocus(state, questId) {
    if (state.focus && state.focus.questId === questId) state.focus = null;
  }
  function startFocus(state, questId, now) {
    const q = state.today.quests.find((x) => x.id === questId);
    if (!q || q.done) return false;
    const total = Math.min(questMinutes(q), MAX_FOCUS_MINUTES) * 60;
    state.focus = { questId, total, left: total, endsAt: now.getTime() + total * 1000 };
    return true;
  }
  function pauseFocus(state, now) {
    const f = focusInfo(state, now);
    if (!f || !f.running) return false;
    state.focus.left = f.left;
    state.focus.endsAt = null;
    return true;
  }
  function resumeFocus(state, now) {
    const f = focusInfo(state, now);
    if (!f || f.running || f.over) return false;
    state.focus.endsAt = now.getTime() + f.left * 1000;
    return true;
  }
  function extendFocus(state, minutes, now) {
    const f = focusInfo(state, now);
    if (!f || !f.over) return false;
    const left = minutes * 60;
    state.focus = { questId: f.quest.id, total: f.total + left, left, endsAt: now.getTime() + left * 1000 };
    return true;
  }
  function stopFocus(state) {
    state.focus = null;
  }

  function addCustomQuest(state, title, stat, diff, minutes) {
    const t = validQuest(title, stat, diff, minutes);
    if (!t) return false;
    state.customQuests.push({ id: 'c' + state.nextId++, title: t, stat, diff, ...opt(minutes) });
    return true;
  }
  function removeCustomQuest(state, id) {
    state.customQuests = state.customQuests.filter((q) => q.id !== id);
  }

  // ---------- 오늘 할 일 · 고정 몬스터 ----------
  const validQuest = (title, stat, diff, minutes) => {
    const t = cleanTitle(title);
    if (minutes !== undefined && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES)) return null;
    return t && STAT_IDS.includes(stat) && [0, 1, 2, 3].includes(diff) ? t : null;
  };
  const opt = (minutes) => (minutes === undefined ? {} : { minutes });
  function finishPlanning(state) {
    state.today.planned = true;
  }
  function addTodo(state, title, stat, diff, minutes) {
    const t = validQuest(title, stat, diff, minutes);
    if (!t || state.today.quests.filter((q) => q.kind === 'todo').length >= MAX_TODOS) return false;
    state.today.quests.push(todayQuest({ id: 't' + state.nextId++, title: t, stat, diff, ...opt(minutes) }, 'todo'));
    return true;
  }
  function removeTodo(state, id) {
    const q = state.today.quests.find((x) => x.id === id);
    if (!q || q.kind !== 'todo' || q.done) return false;
    state.today.quests = state.today.quests.filter((x) => x.id !== id);
    return true;
  }
  function takeLeftover(state, index) {
    const item = state.today.leftover[index];
    if (!item || !addTodo(state, item.title, item.stat, item.diff, item.minutes)) return false;
    state.today.leftover.splice(index, 1);
    return true;
  }
  function dropLeftover(state, index) {
    state.today.leftover.splice(index, 1);
  }
  function addRoutine(state, title, stat, diff, minutes) {
    const t = validQuest(title, stat, diff, minutes);
    if (!t || state.routines.length >= MAX_ROUTINES) return false;
    const routine = { id: 'd' + state.nextId++, title: t, stat, diff, ...opt(minutes) };
    state.routines.push(routine);
    // 추천 → 고정 → 할 일 순서를 지킨다
    const quests = state.today.quests;
    const at = quests.findIndex((q) => q.kind === 'todo');
    quests.splice(at < 0 ? quests.length : at, 0, todayQuest(routine, 'routine'));
    return true;
  }
  // 내일부터 나오지 않는다. 오늘 이미 잡은 것은 기록으로 남긴다.
  function removeRoutine(state, id) {
    state.routines = state.routines.filter((r) => r.id !== id);
    state.today.quests = state.today.quests.filter((q) => !(q.id === id && q.kind === 'routine' && !q.done));
  }

  // ---------- 내 페이스, 이름, 쉬는 기간 ----------
  // patch: { dayStart?: 0~12, picks?: 1~5, skip?: [스탯] } 중 바꿀 것만. 추천 개수와 뺀 스탯은 다음 날부터 적용된다.
  function setPace(state, patch) {
    const next = { ...state.pace, ...patch };
    const okSkip = Array.isArray(next.skip) && next.skip.every((id) => STAT_IDS.includes(id)) &&
      new Set(next.skip).size === next.skip.length && next.skip.length < STAT_IDS.length;
    if (!Number.isInteger(next.dayStart) || next.dayStart < 0 || next.dayStart > 12) return false;
    if (!Number.isInteger(next.picks) || next.picks < 1 || next.picks > 5 || !okSkip) return false;
    state.pace = { dayStart: next.dayStart, picks: next.picks, skip: next.skip.slice() };
    return true;
  }
  function rename(state, name) {
    const n = typeof name === 'string' ? name.trim() : '';
    if (n.length < 1 || n.length > 12) return false;
    state.name = n;
    return true;
  }
  const MAX_REST_DAYS = 30;
  function isRestDay(state, key) {
    return state.rests.some((r) => key >= r.from && key <= r.to);
  }
  function restInfo(state) {
    const today = state.today.dayKey;
    const r = state.rests.find((x) => today >= x.from && today <= x.to);
    return r ? { from: r.from, to: r.to, daysLeft: dayDiff(today, r.to) + 1 } : null;
  }
  // 오늘부터 days일 동안 쉰다. 그동안은 알림이 없고 연속 기록이 끊기지 않는다.
  function startRest(state, days) {
    if (!Number.isInteger(days) || days < 1 || days > MAX_REST_DAYS || restInfo(state)) return false;
    const today = state.today.dayKey;
    state.rests.push({ from: today, to: addDays(today, days - 1) });
    if (state.rests.length > 60) state.rests = state.rests.slice(-60);
    return true;
  }
  function endRest(state) {
    const today = state.today.dayKey;
    state.rests = state.rests
      .map((r) => (today >= r.from && today <= r.to ? { from: r.from, to: addDays(today, -1) } : r))
      .filter((r) => r.to >= r.from);
  }

  // ---------- 알림 ----------
  const isClock = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  // 하루에 한 번 "오늘 하나만" 알림을 받을 시각. null이면 끈다.
  function setRemindAt(state, at) {
    if (at !== null && !isClock(at)) return false;
    state.remindAt = at;
    return true;
  }
  function setRoutineTime(state, id, at) {
    const routine = state.routines.find((r) => r.id === id);
    if (!routine || (at !== null && !isClock(at))) return false;
    if (at === null) delete routine.at;
    else routine.at = at;
    return true;
  }
  // 데스크톱 쪽에 넘길 알림 목록. done: 오늘은 이미 해서 울릴 필요가 없다.
  function reminders(state) {
    const items = [];
    if (restInfo(state)) return { dayKey: state.today.dayKey, dayStart: state.pace.dayStart, items };
    if (state.remindAt) {
      items.push({
        id: 'daily', at: state.remindAt, title: 'Life RPG',
        body: '오늘의 퀘스트가 기다리고 있어요. 하나만 해도 충분해요.',
        done: state.today.quests.some((q) => q.done),
      });
    }
    for (const r of state.routines) {
      if (!r.at) continue;
      const q = state.today.quests.find((t) => t.id === r.id && t.kind === 'routine');
      items.push({ id: r.id, at: r.at, title: 'Life RPG', body: T('{0} 할 시간이에요.', r.title), done: !!(q && q.done) });
    }
    return { dayKey: state.today.dayKey, dayStart: state.pace.dayStart, items };
  }

  // ---------- 날짜별 기록 보기 ----------
  // known: 그날 끝낸 퀘스트 목록이 남아 있는지 (이 기능이 생기기 전의 날은 개수만 안다)
  function dayView(state, key) {
    const isToday = state.today && state.today.dayKey === key;
    const saved = state.days[key];
    const done = isToday
      ? state.today.quests.filter((q) => q.done).map((q) => ({ title: q.title, stat: q.stat, kind: q.kind, ...(q.from ? { from: q.from.title } : {}) }))
      : saved ? saved.done : [];
    return {
      key,
      isToday: !!isToday,
      count: state.history[key] || 0,
      total: isToday ? state.today.quests.length : saved ? saved.total : 0,
      done,
      known: !!(isToday || saved),
      journal: state.journal[key] || '',
      purchases: state.purchases.filter((p) => p.dayKey === key).map((p) => ({ title: p.title, price: p.price })),
    };
  }

  // ---------- 주간 돌아보기 ----------
  function weekStart(key) {
    const dow = new Date(keyToUtc(key)).getUTCDay(); // 0 = 일
    return addDays(key, -((dow + 6) % 7));
  }
  // monday로 시작하는 한 주를 모아 본다. 날의 state: done | rest | today | future | before(기록 시작 전)
  function weekReview(state, monday) {
    const today = state.today.dayKey;
    const first = Object.keys(state.history).sort()[0] || today;
    const stats = Object.fromEntries(STAT_IDS.map((id) => [id, 0]));
    const days = [];
    const journals = [];
    let quests = 0;
    let kills = 0;
    let activeDays = 0;
    for (let i = 0; i < 7; i++) {
      const key = addDays(monday, i);
      const v = dayView(state, key);
      let st = 'rest';
      if (key > today) st = 'future';
      else if (key < first) st = 'before';
      else if (v.count > 0) st = 'done';
      else if (key === today) st = 'today';
      days.push({ key, count: v.count, state: st });
      quests += v.count;
      if (v.count > 0) activeDays += 1;
      for (const q of v.done) stats[q.stat] += 1;
      kills += key === today ? state.today.kills : (state.days[key] && state.days[key].kills) || 0;
      if (v.journal) journals.push({ key, text: v.journal });
    }
    let topStat = null;
    for (const id of STAT_IDS) if (stats[id] > 0 && (topStat === null || stats[id] > stats[topStat])) topStat = id;
    return { start: monday, end: addDays(monday, 6), days, quests, kills, activeDays, stats, topStat, journals };
  }
  // 새 주가 되었고 지난주에 한 일이 있으면, 그 주의 월요일을 돌려준다 (아직 안 본 경우만).
  function reviewPending(state) {
    const last = addDays(weekStart(state.today.dayKey), -7);
    if (state.reviewSeen === last) return null;
    return weekReview(state, last).quests > 0 ? last : null;
  }
  function markReviewSeen(state, monday) {
    state.reviewSeen = monday;
  }

  // ---------- 하루 마무리 일기 ----------
  function setJournal(state, text) {
    const none = { ok: false, xp: 0, levelUp: false };
    if (typeof text !== 'string') return none;
    const t = text.trim();
    if (t.length > JOURNAL_MAX) return none;
    const day = state.today.dayKey;
    if (!t) {
      delete state.journal[day];
      return { ...none, ok: true };
    }
    state.journal[day] = t;
    if (state.today.journalRewarded) return { ...none, ok: true };
    const levelBefore = levelInfo(state.totalXp).level;
    state.today.journalRewarded = true;
    state.totalXp += JOURNAL_XP;
    return { ok: true, xp: JOURNAL_XP, levelUp: levelInfo(state.totalXp).level > levelBefore };
  }

  // ---------- 필드 몬스터와 공격권 ----------
  function pushLog(state, line) {
    state.battleLog.unshift(line);
    state.battleLog = state.battleLog.slice(0, 5);
  }
  function fieldInfo(state) {
    const { index, hp } = state.field;
    const zoneIndex = Math.floor(index / ZONE_SIZE);
    const zone = QuestData.ZONES[zoneIndex % QuestData.ZONES.length];
    const lap = Math.floor(zoneIndex / QuestData.ZONES.length);
    const slot = index % ZONE_SIZE;
    const boss = isZoneBoss(index);
    const monster = boss ? zone.boss : zone.monsters[slot];
    return {
      index, hp, max: fieldMax(index),
      name: monster.name, sprite: monster.sprite, colors: monster.colors || null,
      isBoss: boss,
      level: index + 1,
      zone: zoneIndex + 1,
      zoneName: lap > 0 ? T('{0} {1}회차', zone.name, lap + 1) : zone.name,
      theme: zone.theme,
      slot: slot + 1,
      zoneSize: ZONE_SIZE,
    };
  }
  function attackDamage(state) {
    const weapon = state.equipped.weapon && ItemData.byId(state.equipped.weapon);
    return BASE_DAMAGE + ItemData.attackOf(weapon) + (levelInfo(state.totalXp).level - 1) * 2;
  }
  // 공격권 한 장을 써서 필드 몬스터를 때린다. 체력은 저장되어 다음에 이어진다.
  function attack(state, rng) {
    const none = { ok: false, damage: 0, killed: false, zoneCleared: false, xp: 0, gold: 0, drop: null, levelUp: false, monster: null };
    if (state.tickets < 1) return none;
    const monster = fieldInfo(state);
    const damage = attackDamage(state);
    state.tickets -= 1;
    state.field.hp -= damage;
    if (state.field.hp > 0) {
      pushLog(state, T('{0}에게 {1} 피해를 입혔어요.', monster.name, damage));
      return { ...none, ok: true, damage, monster };
    }
    // 구역 보스는 보상이 두 배고 희귀 이상 장비를 반드시 준다
    const times = monster.isBoss ? 2 : 1;
    const xp = KILL_XP * times;
    const gold = KILL_GOLD * times;
    const levelBefore = levelInfo(state.totalXp).level;
    state.totalXp += xp;
    state.gold += gold;
    state.kills += 1;
    state.today.kills += 1;
    state.field = { index: monster.index + 1, hp: fieldMax(monster.index + 1) };
    const drop = monster.isBoss ? rollDrop(state, 'boss', 1, rng) : rollDrop(state, 'monster', KILL_DROP_CHANCE, rng);
    pushLog(state, T('{0} 처치! +{1} XP, +{2} G{3}', monster.name, xp, gold, drop ? T(', {0} 획득', drop.name) : ''));
    if (monster.isBoss) pushLog(state, T('{0} 돌파! 다음은 {1}.', monster.zoneName, fieldInfo(state).zoneName));
    return {
      ok: true, damage, killed: true, zoneCleared: monster.isBoss, xp, gold, drop,
      levelUp: levelInfo(state.totalXp).level > levelBefore, monster,
    };
  }

  // ---------- 주간 보스 ----------
  function setBoss(state, title, steps, now) {
    const t = cleanTitle(title);
    const list = (Array.isArray(steps) ? steps : []).map((s) => String(s).trim()).filter(Boolean);
    // 잡은 보스는 그 주가 끝날 때까지 남는다 (보스 보상은 한 주에 한 번)
    if (state.boss && state.boss.defeated) return false;
    if (!t || list.length < 1 || list.length > 5) return false;
    state.boss = {
      weekKey: weekKey(now, state.pace.dayStart),
      title: t,
      steps: list.map((text) => ({ text: text.slice(0, 60), done: false })),
      defeated: false,
    };
    return true;
  }
  function toggleBossStep(state, index, rng) {
    const boss = state.boss;
    if (!boss || boss.defeated || !boss.steps[index]) return { defeated: false, drop: null };
    boss.steps[index].done = !boss.steps[index].done;
    if (boss.steps.every((s) => s.done)) {
      boss.defeated = true;
      state.totalXp += BOSS_REWARD;
      state.gold += BOSS_REWARD;
      state.bossesDefeated += 1;
      return { defeated: true, drop: rng ? rollDrop(state, 'boss', 1, rng) : null };
    }
    return { defeated: false, drop: null };
  }
  function clearBoss(state) {
    if (state.boss && state.boss.defeated) return;
    state.boss = null;
  }

  // ---------- 상점 ----------
  function addReward(state, title, price) {
    const t = cleanTitle(title);
    if (!t || !Number.isInteger(price) || price < 1 || price > 99999) return false;
    state.shop.push({ id: 'r' + state.nextId++, title: t, price });
    return true;
  }
  // 이름과 가격을 고친다. 이미 산 기록(purchases)은 산 때의 이름과 가격 그대로 둔다.
  function editReward(state, id, title, price) {
    const r = state.shop.find((x) => x.id === id);
    const t = cleanTitle(title);
    if (!r || !t || !Number.isInteger(price) || price < 1 || price > 99999) return false;
    r.title = t;
    r.price = price;
    return true;
  }
  function removeReward(state, id) {
    state.shop = state.shop.filter((r) => r.id !== id);
  }
  function buyReward(state, id, now) {
    const r = state.shop.find((x) => x.id === id);
    if (!r || state.gold < r.price) return false;
    state.gold -= r.price;
    state.purchases.unshift({ dayKey: dayKey(now, state.pace.dayStart), title: r.title, price: r.price });
    state.purchases = state.purchases.slice(0, 50);
    return true;
  }

  const api = {
    XP_BY_DIFF, COMEBACK_BONUS, BOSS_REWARD, JOB_MIN_STAT, JOB_XP_PCT,
    bonuses, updateJob, title, rollDrop, equip, unequip,
    dayKey, weekKey, dayDiff, addDays, levelInfo, statValue, newState,
    pool, pickQuests, startDay, toggleQuest, rerollQuest, currentStreak,
    addCustomQuest, removeCustomQuest,
    BASE_DAMAGE, KILL_XP, KILL_GOLD, fieldInfo, attackDamage, attack,
    MAX_MINUTES, diffForMinutes, dayView,
    questMinutes, canShrink, smallTitle, shrinkQuest, restoreQuest,
    focusInfo, startFocus, pauseFocus, resumeFocus, extendFocus, stopFocus,
    weekStart, weekReview, reviewPending, markReviewSeen,
    isClock, setRemindAt, setRoutineTime, reminders,
    setPace, rename, MAX_REST_DAYS, isRestDay, restInfo, startRest, endRest,
    MAX_TODOS, MAX_ROUTINES, JOURNAL_XP, JOURNAL_MAX,
    finishPlanning, addTodo, removeTodo, takeLeftover, dropLeftover, addRoutine, removeRoutine, setJournal,
    setBoss, toggleBossStep, clearBoss,
    addReward, editReward, removeReward, buyReward,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.Rules = api;
})();
