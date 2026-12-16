const { test } = require('node:test');
const assert = require('node:assert');
require('../js/i18n.js').setLang('ko'); // 이 파일의 기대값은 한국어 문장이다
const Rules = require('../js/rules.js');
const Storage_ = require('../js/storage.js');

function fakeStore(initial) {
  const m = new Map(initial ? [[Storage_.KEY, initial]] : []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
function sample() {
  const now = new Date(2026, 11, 14, 12);
  const s = Rules.newState('테스터', '목표', now);
  Rules.startDay(s, now, () => 0.3);
  return s;
}

test('save 후 load하면 같은 상태', () => {
  const store = fakeStore();
  const s = sample();
  Storage_.save(store, s);
  assert.deepEqual(Storage_.load(store), JSON.parse(JSON.stringify(s)));
});
test('load: 값 없음·깨진 JSON·다른 버전·음수 골드는 null', () => {
  assert.equal(Storage_.load(fakeStore()), null);
  assert.equal(Storage_.load(fakeStore('{깨진')), null);
  assert.equal(Storage_.load(fakeStore('{"version":2}')), null);
  assert.equal(Storage_.load(fakeStore('null')), null);
  const bad = sample();
  bad.gold = -1;
  assert.equal(Storage_.load(fakeStore(JSON.stringify(bad))), null);
});
test('parseImport: 엉뚱한 내용은 정해진 문구로 throw, 올바른 파일은 통과', () => {
  for (const t of ['[]', 'hello', '{"app":"other","version":1}']) {
    assert.throws(() => Storage_.parseImport(t), { message: '올바른 Life RPG 파일이 아니에요' });
  }
  const s = sample();
  assert.deepEqual(Storage_.parseImport(JSON.stringify(s)), JSON.parse(JSON.stringify(s)));
});

test('validate: 최상위는 맞지만 속이 깨진 파일은 거부', () => {
  const cases = {
    '모르는 스탯의 오늘 퀘스트': (s) => { s.today.quests[0].stat = 'magic'; },
    '난이도 9': (s) => { s.today.quests[1].diff = 9; },
    'null 커스텀 퀘스트': (s) => { s.customQuests.push(null); },
    'null 상점 항목': (s) => { s.shop.push(null); },
    '가격이 문자열': (s) => { s.shop[0].price = '50'; },
    'dayKey 없는 구매': (s) => { s.purchases.push({ title: 'x', price: 1 }); },
    'null 보스 단계': (s) => { s.boss = { weekKey: '2026-12-14', title: 'x', steps: [null], defeated: false }; },
    '터무니없는 경험치': (s) => { s.totalXp = 1e300; },
    '오늘 기록 없음': (s) => { delete s.history[s.today.dayKey]; },
    '기록 값이 문자열': (s) => { s.history['2026-12-01'] = 'a'; },
  };
  for (const [name, breakIt] of Object.entries(cases)) {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, name);
  }
  const ok = sample();
  Rules.setBoss(ok, '보스', ['a'], new Date(2026, 11, 14, 12));
  Rules.addCustomQuest(ok, '기타', 'skill', 1);
  Rules.toggleQuest(ok, ok.today.quests[0].id);
  ok.gold = 100; Rules.buyReward(ok, ok.shop[0].id, new Date(2026, 11, 14, 12));
  assert.equal(Storage_.validate(JSON.parse(JSON.stringify(ok))), true);
});

// ---------- 데이터 이전 ----------
test('migrate: 옛 버전을 차례로 올린다', () => {
  const migrations = {
    1: (s) => ({ ...s, version: 2, a: 1 }),
    2: (s) => ({ ...s, version: 3, b: s.a + 1 }),
  };
  assert.deepEqual(Storage_.migrate({ version: 1 }, migrations, 3), { version: 3, a: 1, b: 2 });
  assert.deepEqual(Storage_.migrate({ version: 3, k: 1 }, migrations, 3), { version: 3, k: 1 });
});
test('migrate: 이전 방법이 없는 버전이면 null', () => {
  assert.equal(Storage_.migrate({ version: 1 }, {}, 2), null);
  assert.equal(Storage_.migrate({ version: 0 }, {}, 1), null);
  assert.equal(Storage_.migrate({ version: 'x' }, {}, 1), null);
});
test('read: 상태를 구분한다 (empty / ok / corrupt / newer)', () => {
  assert.equal(Storage_.read(fakeStore()).status, 'empty');
  const good = JSON.stringify(sample());
  const r = Storage_.read(fakeStore(good));
  assert.equal(r.status, 'ok');
  assert.equal(r.state.name, '테스터');
  const c = Storage_.read(fakeStore('{깨진'));
  assert.equal(c.status, 'corrupt');
  assert.equal(c.state, null);
  assert.equal(c.raw, '{깨진');
  const newer = JSON.stringify({ ...sample(), version: Storage_.CURRENT_VERSION + 1 });
  assert.equal(Storage_.read(fakeStore(newer)).status, 'newer');
});
test('parseImport: 더 새 버전 파일은 따로 알려준다', () => {
  const newer = JSON.stringify({ ...sample(), version: Storage_.CURRENT_VERSION + 1 });
  assert.throws(() => Storage_.parseImport(newer), { message: '더 새 버전의 Life RPG에서 만든 파일이에요' });
});

// ---------- 0.3: 1판 기록을 2판으로 ----------
function v1Sample() {
  const s = sample();
  delete s.inventory; delete s.equipped; delete s.job;
  delete s.routines; delete s.journal; delete s.pickHistory;
  delete s.tickets; delete s.kills; delete s.field; delete s.battleLog; delete s.days; delete s.reviewSeen; delete s.remindAt; delete s.pace; delete s.rests; delete s.today.kills;
  delete s.today.planned; delete s.today.leftover; delete s.today.journalRewarded;
  s.version = 1;
  s.today.quests.forEach((q) => { delete q.gotXp; delete q.gotGold; delete q.dropRolled; delete q.kind; });
  s.today.quests[1].done = true;
  s.totalXp = 20; s.gold = 20; s.history[s.today.dayKey] = 1; s.totalDone = 1;
  s.statPoints[s.today.quests[1].stat] = 1;
  return s;
}
test('1판 기록을 읽으면 지금 판으로 옮겨지고 진행은 그대로다', () => {
  const r = Storage_.read(fakeStore(JSON.stringify(v1Sample())));
  assert.equal(r.status, 'ok');
  const s = r.state;
  assert.equal(s.version, 9);
  assert.equal(s.totalXp, 20);
  assert.equal(s.name, '테스터');
  assert.deepEqual(s.inventory, ['w1']);
  assert.deepEqual(s.equipped, { weapon: 'w1', armor: null, charm: null });
  assert.equal(s.job, null);
  assert.deepEqual([s.today.quests[1].gotXp, s.today.quests[1].gotGold, s.today.quests[1].dropRolled], [20, 20, true]);
  assert.deepEqual([s.today.quests[0].gotXp, s.today.quests[0].dropRolled], [0, false]);
  // 옮긴 뒤에도 규칙이 그대로 돈다: 되돌리기
  assert.equal(Rules.toggleQuest(s, s.today.quests[1].id).ok, true);
  assert.equal(s.totalXp, 0);
});
test('validate(2판): 장비 칸과 직업이 이상하면 거부', () => {
  const bad = [
    (s) => { s.inventory = 'w1'; },
    (s) => { s.inventory.push(5); },
    (s) => { s.equipped = { weapon: 'w1' }; },
    (s) => { s.equipped.armor = 3; },
    (s) => { s.job = 'ninja'; },
    (s) => { delete s.today.quests[0].gotXp; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
});

// ---------- 0.4: 2판 기록을 3판으로 ----------
test('2판 기록을 읽으면 지금 판으로 옮겨진다: 추천은 pick, 계획은 끝난 것으로', () => {
  const v2 = sample();
  delete v2.routines; delete v2.journal; delete v2.pickHistory;
  delete v2.tickets; delete v2.kills; delete v2.field; delete v2.battleLog; delete v2.days; delete v2.reviewSeen; delete v2.remindAt; delete v2.pace; delete v2.rests; delete v2.today.kills;
  delete v2.today.planned; delete v2.today.leftover; delete v2.today.journalRewarded;
  v2.today.quests.forEach((q) => { delete q.kind; });
  v2.version = 2;
  v2.history['2026-12-13'] = 3;
  const r = Storage_.read(fakeStore(JSON.stringify(v2)));
  assert.equal(r.status, 'ok');
  const s = r.state;
  assert.equal(s.version, 9);
  assert.deepEqual(s.routines, []);
  assert.deepEqual(s.journal, {});
  assert.deepEqual(s.pickHistory, s.history);
  assert.equal(s.today.planned, true);
  assert.deepEqual(s.today.quests.map((q) => q.kind), ['pick', 'pick', 'pick']);
  assert.equal(Rules.addTodo(s, '옮긴 뒤에도 된다', 'life', 0), true);
  assert.equal(Storage_.validate(s), true);
});
test('validate(3판): 할 일·고정·일기가 이상하면 거부', () => {
  const bad = [
    (s) => { s.today.quests[0].kind = 'boss'; },
    (s) => { s.routines = [{ id: 'd1', title: 'x' }]; },
    (s) => { s.journal = { '2026-12-14': 5 }; },
    (s) => { s.journal = []; },
    (s) => { s.pickHistory = { a: 'x' }; },
    (s) => { delete s.today.planned; },
    (s) => { s.today.leftover = [{ title: 'x' }]; },
    (s) => { s.today.journalRewarded = 'yes'; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
  const ok = sample();
  Rules.addTodo(ok, '할 일', 'life', 0);
  Rules.addRoutine(ok, '물', 'body', 0);
  Rules.setJournal(ok, '일기');
  assert.equal(Storage_.validate(JSON.parse(JSON.stringify(ok))), true);
});

// ---------- 0.6: 3판 기록을 4판으로 ----------
test('3판 기록을 읽으면 지금 판으로 옮겨진다: 공격권 1개와 첫 몬스터', () => {
  const v3 = sample();
  delete v3.tickets; delete v3.kills; delete v3.field; delete v3.battleLog; delete v3.days; delete v3.reviewSeen; delete v3.remindAt; delete v3.pace; delete v3.rests; delete v3.today.kills;
  v3.version = 3;
  v3.totalXp = 77;
  const r = Storage_.read(fakeStore(JSON.stringify(v3)));
  assert.equal(r.status, 'ok');
  const s = r.state;
  assert.equal(s.version, 9);
  assert.equal(s.totalXp, 77);
  assert.equal(s.tickets, 1);
  assert.equal(s.kills, 0);
  assert.deepEqual(s.field, { index: 0, hp: 80 });
  assert.deepEqual(s.battleLog, []);
  assert.equal(Rules.attack(s, () => 0.99).ok, true);
});
test('validate(4판): 공격권·필드 몬스터가 이상하면 거부', () => {
  const bad = [
    (s) => { s.tickets = -1; },
    (s) => { s.tickets = 1.5; },
    (s) => { s.kills = 'x'; },
    (s) => { s.field = null; },
    (s) => { s.field.hp = 0; },
    (s) => { s.field.index = -1; },
    (s) => { s.battleLog = [1]; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
});

// ---------- 0.7: 4판 기록을 5판으로 ----------
test('4판 기록을 읽으면 지금 판으로 옮겨진다: 날짜별 기록은 비어서 시작', () => {
  const v4 = sample();
  delete v4.days; delete v4.reviewSeen; delete v4.remindAt; delete v4.pace; delete v4.rests; delete v4.today.kills;
  v4.version = 4;
  const r = Storage_.read(fakeStore(JSON.stringify(v4)));
  assert.equal(r.status, 'ok');
  assert.equal(r.state.version, 9);
  assert.deepEqual(r.state.days, {});
});
test('validate(5판): 날짜별 기록과 분이 이상하면 거부', () => {
  const bad = [
    (s) => { s.days = []; },
    (s) => { s.days = { '2026-12-13': { done: 'x', total: 1 } }; },
    (s) => { s.days = { '2026-12-13': { done: [{ title: 1, stat: 'life', kind: 'todo' }], total: 1 } }; },
    (s) => { s.days = { '2026-12-13': { done: [], total: -1 } }; },
    (s) => { s.today.quests[0].minutes = 0; },
    (s) => { s.today.quests[0].minutes = 'x'; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
  const ok = sample();
  Rules.addTodo(ok, '산책', 'body', 2, 25);
  Rules.addRoutine(ok, '물', 'body', 0, 1);
  Rules.toggleQuest(ok, ok.today.quests[0].id);
  Rules.startDay(ok, new Date(2026, 11, 15, 12), () => 0.3);
  assert.equal(Storage_.validate(JSON.parse(JSON.stringify(ok))), true);
});

// ---------- 0.8: 5판 기록을 6판으로 ----------
test('5판 기록을 읽으면 지금 판으로 옮겨진다', () => {
  const v5 = sample();
  delete v5.reviewSeen; delete v5.remindAt; delete v5.pace; delete v5.rests; delete v5.today.kills;
  v5.version = 5;
  v5.days['2026-12-13'] = { done: [], total: 3 };
  const r = Storage_.read(fakeStore(JSON.stringify(v5)));
  assert.equal(r.status, 'ok');
  assert.equal(r.state.version, 9);
  assert.equal(r.state.reviewSeen, null);
  assert.equal(r.state.today.kills, 0);
  assert.equal(Rules.weekReview(r.state, '2026-12-07').kills, 0);
});
test('validate(6판): 돌아보기 표시와 날짜별 처치 수가 이상하면 거부', () => {
  const bad = [
    (s) => { s.reviewSeen = 5; },
    (s) => { delete s.today.kills; },
    (s) => { s.today.kills = -1; },
    (s) => { s.days = { '2026-12-13': { done: [], total: 1, kills: 'x' } }; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
});

// ---------- 0.9: 6판 기록을 7판으로 ----------
test('6판 기록을 읽으면 지금 판으로 옮겨진다: 알림은 꺼진 채로 시작', () => {
  const v6 = sample();
  delete v6.remindAt; delete v6.pace; delete v6.rests;
  v6.version = 6;
  const r = Storage_.read(fakeStore(JSON.stringify(v6)));
  assert.equal(r.status, 'ok');
  assert.equal(r.state.version, 9);
  assert.equal(r.state.remindAt, null);
});
test('validate(7판): 알림 시각이 이상하면 거부', () => {
  const bad = [
    (s) => { s.remindAt = '25:00'; },
    (s) => { delete s.remindAt; },
    (s) => { s.routines = [{ id: 'd1', title: 'x', stat: 'life', diff: 0, at: '8시' }]; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
  const ok = sample();
  Rules.addRoutine(ok, '일어나기', 'life', 0);
  Rules.setRoutineTime(ok, ok.routines[0].id, '08:00');
  Rules.setRemindAt(ok, '21:15');
  assert.equal(Storage_.validate(JSON.parse(JSON.stringify(ok))), true);
});

// ---------- 0.11: 7판 기록을 8판으로 ----------
test('7판 기록을 읽으면 8판으로 옮겨진다: 페이스는 예전과 같은 값으로', () => {
  const v7 = sample();
  delete v7.pace; delete v7.rests;
  v7.version = 7;
  const r = Storage_.read(fakeStore(JSON.stringify(v7)));
  assert.equal(r.status, 'ok');
  assert.equal(r.state.version, 9);
  assert.deepEqual(r.state.pace, { dayStart: 4, picks: 3, skip: [] });
  assert.deepEqual(r.state.rests, []);
});
test('validate(8판): 페이스와 쉬는 기간이 이상하면 거부', () => {
  const bad = [
    (s) => { s.pace.dayStart = 13; },
    (s) => { s.pace.picks = 0; },
    (s) => { s.pace.skip = ['body', 'mind', 'skill', 'life', 'social']; },
    (s) => { s.pace.skip = ['x']; },
    (s) => { delete s.pace; },
    (s) => { s.rests = [{ from: '2026-12-14' }]; },
    (s) => { s.rests = [{ from: 'x', to: 'y' }]; },
    (s) => { s.rests = 'x'; },
  ];
  bad.forEach((breakIt, i) => {
    const s = JSON.parse(JSON.stringify(sample()));
    breakIt(s);
    assert.equal(Storage_.validate(s), false, `case ${i}`);
  });
  const ok = sample();
  Rules.setPace(ok, { dayStart: 6, picks: 5, skip: ['social'] });
  Rules.startRest(ok, 3);
  assert.equal(Storage_.validate(JSON.parse(JSON.stringify(ok))), true);
});

test('8판 기록(0.16)은 9판으로 옮겨지고 타이머는 꺼진 채로 시작한다', () => {
  const old = Rules.newState('용사', '', new Date(2026, 11, 14, 12));
  Rules.startDay(old, new Date(2026, 11, 14, 12), Math.random);
  old.version = 8;
  delete old.focus;
  const next = Storage_.parseImport(JSON.stringify(old));
  assert.equal(next.version, 9);
  assert.equal(next.focus, null);
  assert.deepEqual(next.today, old.today);
});
test('쪼갠 퀘스트와 타이머가 저장되고, 모양이 틀리면 받지 않는다', () => {
  const now = new Date(2026, 11, 14, 12);
  const s = Rules.newState('용사', '', now);
  Rules.startDay(s, now, Math.random);
  Rules.addTodo(s, '방 청소', 'life', 2, 30);
  const id = s.today.quests[3].id;
  Rules.shrinkQuest(s, id, '바닥만 보기');
  Rules.startFocus(s, id, now);
  assert.deepEqual(Storage_.parseImport(JSON.stringify(s)), s);
  const bad = (change) => { const c = JSON.parse(JSON.stringify(s)); change(c); assert.equal(Storage_.validate(c), false); };
  bad((c) => { c.today.quests[3].from = '방 청소'; });
  bad((c) => { c.today.quests[3].from.diff = 9; });
  bad((c) => { c.focus.total = 0; });
  bad((c) => { c.focus.endsAt = 'soon'; });
  bad((c) => { delete c.focus; });
});
