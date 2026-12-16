const { test } = require('node:test');
const assert = require('node:assert');
require('../js/i18n.js').setLang('ko'); // 이 파일의 기대값은 한국어 문장이다
const Rules = require('../js/rules.js');
const QuestData = require('../js/quests.js');

function lcg(seed) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
}
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h);
function fresh(now = at(2026, 12, 14), seed = 1) {
  const s = Rules.newState('테스터', '', now);
  Rules.startDay(s, now, lcg(seed));
  return s;
}
function completeAll(s) {
  for (const q of s.today.quests) if (!q.done) Rules.toggleQuest(s, q.id);
}
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- Task 1 ----------
test('dayKey: 새벽 3:59는 전날, 4:00은 당일', () => {
  assert.equal(Rules.dayKey(new Date(2026, 11, 15, 3, 59)), '2026-12-14');
  assert.equal(Rules.dayKey(new Date(2026, 11, 15, 4, 0)), '2026-12-15');
});
test('weekKey: 월요일 03:00은 지난주, 일요일은 그 주 월요일', () => {
  assert.equal(Rules.weekKey(new Date(2026, 11, 14, 3, 0)), '2026-12-07');
  assert.equal(Rules.weekKey(new Date(2026, 11, 14, 12, 0)), '2026-12-14');
  assert.equal(Rules.weekKey(new Date(2026, 11, 20, 12, 0)), '2026-12-14');
});
test('dayDiff: 월을 넘어간다', () => {
  assert.equal(Rules.dayDiff('2026-12-30', '2027-01-02'), 3);
});
test('levelInfo', () => {
  assert.deepEqual(Rules.levelInfo(0), { level: 1, into: 0, needed: 100 });
  assert.deepEqual(Rules.levelInfo(100), { level: 2, into: 0, needed: 150 });
  assert.deepEqual(Rules.levelInfo(260), { level: 3, into: 10, needed: 200 });
});
test('statValue', () => {
  assert.equal(Rules.statValue(0), 1);
  assert.equal(Rules.statValue(5), 2);
  assert.equal(Rules.statValue(9), 2);
});
test('POOL: 스탯×난이도마다 4개 이상, id 중복 없음', () => {
  assert.equal(QuestData.STATS.length, 5);
  for (const st of QuestData.STATS) {
    for (let d = 0; d <= 3; d++) {
      const n = QuestData.POOL.filter((q) => q.stat === st.id && q.diff === d).length;
      assert.ok(n >= 4, `${st.id}/${d}: ${n}`);
    }
  }
  assert.equal(new Set(QuestData.POOL.map((q) => q.id)).size, QuestData.POOL.length);
});
test('newState: 레벨 1, 골드 0, 상점 3개', () => {
  const s = Rules.newState('나', '취업', at(2026, 12, 14));
  assert.equal(Rules.levelInfo(s.totalXp).level, 1);
  assert.equal(s.gold, 0);
  assert.equal(s.tier, 1);
  assert.deepEqual(s.shop.map((r) => [r.title, r.price]), [['게임 1시간', 50], ['유튜브 30분', 30], ['배달 음식', 150]]);
  assert.equal(s.mainQuest, '취업');
});

// ---------- Task 2 ----------
test('pickQuests: 첫째는 난이도 0, 나머지는 tier 난이도이고 스탯이 다르다', () => {
  for (const tier of [1, 2, 3]) {
    const rng = lcg(tier);
    for (let i = 0; i < 200; i++) {
      const qs = Rules.pickQuests(QuestData.POOL, tier, rng);
      assert.equal(qs.length, 3);
      assert.equal(qs[0].diff, 0);
      assert.equal(qs[1].diff, tier);
      assert.equal(qs[2].diff, tier);
      assert.notEqual(qs[1].stat, qs[2].stat);
    }
  }
});
test('startDay: 같은 날 두 번 호출하면 퀘스트가 그대로', () => {
  const s = fresh();
  const before = clone(s.today.quests);
  const r = Rules.startDay(s, at(2026, 12, 14, 23), lcg(99));
  assert.equal(r.newDay, false);
  assert.deepEqual(s.today.quests, before);
});
test('startDay: 시계가 과거로 가도 다시 뽑지 않는다', () => {
  const s = fresh(at(2026, 12, 15));
  const before = clone(s.today);
  const r = Rules.startDay(s, at(2026, 12, 14), lcg(99));
  assert.equal(r.newDay, false);
  assert.deepEqual(s.today, before);
});
test('startDay: 3일 연속 3개 완료하면 tier 1→2, 다음 날 바로 3이 되지는 않는다', () => {
  const s = fresh(at(2026, 12, 14));
  completeAll(s);
  assert.equal(Rules.startDay(s, at(2026, 12, 15), lcg(2)).tierChange, 0);
  completeAll(s);
  assert.equal(Rules.startDay(s, at(2026, 12, 16), lcg(3)).tierChange, 0);
  completeAll(s);
  const r = Rules.startDay(s, at(2026, 12, 17), lcg(4));
  assert.equal(r.tierChange, 1);
  assert.equal(s.tier, 2);
  assert.equal(s.today.quests[1].diff, 2);
  completeAll(s);
  assert.equal(Rules.startDay(s, at(2026, 12, 18), lcg(5)).tierChange, 0);
  assert.equal(s.tier, 2);
});
test('startDay: 2일 연속 1개 이하면 tier 2→1', () => {
  const s = fresh(at(2026, 12, 14));
  s.tier = 2;
  Rules.toggleQuest(s, s.today.quests[0].id);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  const r = Rules.startDay(s, at(2026, 12, 16), lcg(3));
  assert.equal(r.tierChange, -1);
  assert.equal(s.tier, 1);
});
test('startDay: tier 1에서는 내려가지 않는다', () => {
  const s = fresh(at(2026, 12, 14));
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  const r = Rules.startDay(s, at(2026, 12, 16), lcg(3));
  assert.equal(r.tierChange, 0);
  assert.equal(s.tier, 1);
});
test('toggleQuest: 난이도 1 완료 시 xp 20, gold 20, 스탯 포인트 1', () => {
  const s = fresh();
  const q = s.today.quests[1];
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.ok, true);
  assert.equal(r.xp, 20);
  assert.equal(s.totalXp, 20);
  assert.equal(s.gold, 20);
  assert.equal(s.statPoints[q.stat], 1);
  assert.equal(s.totalDone, 1);
  assert.equal(s.history['2026-12-14'], 1);
  assert.equal(s.bestStreak, 1);
});
test('toggleQuest: 되돌리면 모든 값이 원래대로', () => {
  const s = fresh();
  const before = clone(s);
  const id = s.today.quests[2].id;
  Rules.toggleQuest(s, id);
  const r = Rules.toggleQuest(s, id);
  assert.equal(r.ok, true);
  const after = clone(s);
  after.bestStreak = before.bestStreak;
  assert.deepEqual(after, before);
});
test('toggleQuest: 골드를 쓴 뒤에는 되돌리기 거부', () => {
  const s = fresh();
  const q = s.today.quests[1];
  Rules.toggleQuest(s, q.id);
  s.gold = 0;
  const snap = clone(s);
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.ok, false);
  assert.ok(r.reason);
  assert.deepEqual(clone(s), snap);
});
test('toggleQuest: 100xp를 넘기면 levelUp true', () => {
  const s = fresh();
  s.totalXp = 95;
  const r = Rules.toggleQuest(s, s.today.quests[0].id);
  assert.equal(r.levelUp, true);
  assert.equal(Rules.levelInfo(s.totalXp).level, 2);
});
test('toggleQuest: 스탯 포인트 5가 되면 statUp', () => {
  const s = fresh();
  const q = s.today.quests[0];
  s.statPoints[q.stat] = 4;
  assert.equal(Rules.toggleQuest(s, q.id).statUp, q.stat);
});
test('복귀 보너스: 마지막 활동 3일 뒤 첫 완료에 +30, 두 번째에는 없음, 되돌리면 복구', () => {
  const s = fresh(at(2026, 12, 14));
  Rules.toggleQuest(s, s.today.quests[0].id);
  const xp0 = s.totalXp;
  const r = Rules.startDay(s, at(2026, 12, 17), lcg(7));
  assert.equal(r.comeback, true);
  const [a, b] = s.today.quests;
  const r1 = Rules.toggleQuest(s, a.id);
  assert.equal(r1.bonus, 30);
  assert.equal(s.totalXp, xp0 + 5 + 30);
  const r2 = Rules.toggleQuest(s, b.id);
  assert.equal(r2.bonus, 0);
  Rules.toggleQuest(s, b.id);
  Rules.toggleQuest(s, a.id);
  assert.equal(s.totalXp, xp0);
  assert.equal(s.today.comebackPending, true);
});
test('복귀 보너스: 하루만 쉬면 없음', () => {
  const s = fresh(at(2026, 12, 14));
  Rules.toggleQuest(s, s.today.quests[0].id);
  assert.equal(Rules.startDay(s, at(2026, 12, 16), lcg(7)).comeback, false);
});
test('복귀 보너스: 신규 사용자에게는 없음', () => {
  const s = Rules.newState('a', '', at(2026, 12, 14));
  assert.equal(Rules.startDay(s, at(2026, 12, 14), lcg(1)).comeback, false);
  assert.equal(Rules.startDay(s, at(2026, 12, 24), lcg(1)).comeback, false);
});
test('rerollQuest: 한 번만 되고 난이도가 같고 완료한 퀘스트는 안 된다', () => {
  const s = fresh();
  const q = s.today.quests[1];
  const other = s.today.quests[2];
  assert.equal(Rules.rerollQuest(s, q.id, lcg(5)), true);
  const nq = s.today.quests[1];
  assert.notEqual(nq.id, q.id);
  assert.equal(nq.diff, q.diff);
  assert.notEqual(nq.stat, other.stat);
  assert.equal(nq.rerolled, true);
  assert.equal(Rules.rerollQuest(s, nq.id, lcg(6)), false);
  Rules.toggleQuest(s, other.id);
  assert.equal(Rules.rerollQuest(s, other.id, lcg(6)), false);
});
test('currentStreak: 어제까지 3일 연속이고 오늘 0개면 3, 중간이 비면 끊긴다', () => {
  const s = fresh(at(2026, 12, 14));
  s.history = { '2026-12-11': 1, '2026-12-12': 2, '2026-12-13': 3, '2026-12-14': 0 };
  assert.equal(Rules.currentStreak(s), 3);
  s.history['2026-12-14'] = 1;
  assert.equal(Rules.currentStreak(s), 4);
  delete s.history['2026-12-12'];
  assert.equal(Rules.currentStreak(s), 2);
});
test('쉰 날이 있어도 totalXp·gold·statPoints는 줄지 않는다', () => {
  const s = fresh(at(2026, 12, 14));
  completeAll(s);
  const snap = clone({ x: s.totalXp, g: s.gold, p: s.statPoints, b: s.bestStreak });
  Rules.startDay(s, at(2026, 12, 24), lcg(3));
  assert.deepEqual({ x: s.totalXp, g: s.gold, p: s.statPoints, b: s.bestStreak }, snap);
});
test('addCustomQuest: 공백 제목·41자·잘못된 스탯·난이도 4는 거부', () => {
  const s = fresh();
  assert.equal(Rules.addCustomQuest(s, '   ', 'body', 1), false);
  assert.equal(Rules.addCustomQuest(s, 'ㄱ'.repeat(41), 'body', 1), false);
  assert.equal(Rules.addCustomQuest(s, '기타 연습', 'magic', 1), false);
  assert.equal(Rules.addCustomQuest(s, '기타 연습', 'skill', 4), false);
  assert.equal(Rules.addCustomQuest(s, '  기타 연습  ', 'skill', 1), true);
  assert.equal(s.customQuests[0].title, '기타 연습');
  assert.ok(Rules.pool(s).some((q) => q.id === s.customQuests[0].id));
  Rules.removeCustomQuest(s, s.customQuests[0].id);
  assert.equal(s.customQuests.length, 0);
});

// ---------- Task 3 ----------
test('setBoss: 단계 0개·6개·빈 제목은 거부, 공백 단계는 걸러진다', () => {
  const s = fresh();
  const now = at(2026, 12, 14);
  assert.equal(Rules.setBoss(s, '이력서', [], now), false);
  assert.equal(Rules.setBoss(s, '이력서', ['', '  '], now), false);
  assert.equal(Rules.setBoss(s, '이력서', ['1', '2', '3', '4', '5', '6'], now), false);
  assert.equal(Rules.setBoss(s, ' ', ['1'], now), false);
  assert.equal(s.boss, null);
  assert.equal(Rules.setBoss(s, '이력서', ['양식 찾기', ' ', '초안 쓰기'], now), true);
  assert.deepEqual(s.boss.steps, [{ text: '양식 찾기', done: false }, { text: '초안 쓰기', done: false }]);
  assert.equal(s.boss.weekKey, '2026-12-14');
});
test('toggleBossStep: 중간 단계는 되돌릴 수 있고, 마지막 단계에서 +100xp +100골드, 그 뒤 토글은 무시', () => {
  const s = fresh();
  Rules.setBoss(s, '이력서', ['a', 'b'], at(2026, 12, 14));
  assert.equal(Rules.toggleBossStep(s, 0).defeated, false);
  Rules.toggleBossStep(s, 0);
  assert.equal(s.boss.steps[0].done, false);
  assert.equal(s.totalXp, 0);
  Rules.toggleBossStep(s, 0);
  assert.equal(Rules.toggleBossStep(s, 1).defeated, true);
  assert.equal(s.totalXp, 100);
  assert.equal(s.gold, 100);
  assert.equal(s.bossesDefeated, 1);
  Rules.toggleBossStep(s, 1);
  assert.equal(s.boss.steps[1].done, true);
  assert.equal(s.totalXp, 100);
});
test('startDay: 주가 바뀌면 잡은 보스는 사라지고 못 잡은 보스는 남는다', () => {
  const a = fresh(at(2026, 12, 14));
  Rules.setBoss(a, 'x', ['1'], at(2026, 12, 14));
  Rules.toggleBossStep(a, 0);
  Rules.startDay(a, at(2026, 12, 20), lcg(2));
  assert.ok(a.boss);
  Rules.startDay(a, at(2026, 12, 21), lcg(2));
  assert.equal(a.boss, null);

  const b = fresh(at(2026, 12, 14));
  Rules.setBoss(b, 'x', ['1'], at(2026, 12, 14));
  Rules.startDay(b, at(2026, 12, 21), lcg(2));
  assert.equal(b.boss.title, 'x');
});
test('buyReward: 골드가 모자라면 false이고 그대로, 성공하면 차감되고 기록', () => {
  const s = fresh();
  const id = s.shop[0].id;
  s.gold = 49;
  assert.equal(Rules.buyReward(s, id, at(2026, 12, 14)), false);
  assert.equal(s.gold, 49);
  s.gold = 60;
  assert.equal(Rules.buyReward(s, id, at(2026, 12, 14)), true);
  assert.equal(s.gold, 10);
  assert.deepEqual(s.purchases[0], { dayKey: '2026-12-14', title: '게임 1시간', price: 50 });
});
test('addReward: 가격 0, -5, 1.5, abc, NaN은 거부', () => {
  const s = fresh();
  for (const p of [0, -5, 1.5, 'abc', NaN, 100000]) assert.equal(Rules.addReward(s, '영화', p), false, String(p));
  assert.equal(Rules.addReward(s, '', 10), false);
  assert.equal(Rules.addReward(s, '영화', 80), true);
  assert.equal(s.shop.length, 4);
  Rules.removeReward(s, s.shop[3].id);
  assert.equal(s.shop.length, 3);
});
test('editReward: 이름과 가격을 고치고, 잘못된 값은 받지 않고, 지난 구매 기록은 그대로다', () => {
  const s = fresh(at(2026, 12, 14));
  s.gold = 60;
  const r = s.shop[0];
  const before = { title: r.title, price: r.price };
  assert.equal(Rules.buyReward(s, r.id, at(2026, 12, 14)), true);
  assert.equal(Rules.editReward(s, r.id, '  게임 2시간  ', 90), true);
  assert.deepEqual({ id: s.shop[0].id, title: s.shop[0].title, price: s.shop[0].price }, { id: r.id, title: '게임 2시간', price: 90 });
  assert.equal(s.shop.length, 3);
  assert.deepEqual(s.purchases[0], { dayKey: '2026-12-14', title: before.title, price: before.price });
  for (const p of [0, -5, 1.5, 'abc', NaN, 100000]) assert.equal(Rules.editReward(s, r.id, '영화', p), false, String(p));
  assert.equal(Rules.editReward(s, r.id, '   ', 10), false);
  assert.equal(Rules.editReward(s, 'no-such-id', '영화', 10), false);
  assert.deepEqual({ title: s.shop[0].title, price: s.shop[0].price }, { title: '게임 2시간', price: 90 });
});
test('보스 보상은 한 주에 한 번: 잡은 보스는 그 주에 교체·삭제할 수 없다', () => {
  const s = fresh(at(2026, 12, 14));
  Rules.setBoss(s, 'x', ['1'], at(2026, 12, 14));
  Rules.toggleBossStep(s, 0);
  Rules.clearBoss(s);
  assert.ok(s.boss && s.boss.defeated);
  assert.equal(Rules.setBoss(s, 'y', ['1'], at(2026, 12, 15)), false);
  assert.equal(s.boss.title, 'x');
  assert.equal(s.totalXp, 100);
  Rules.startDay(s, at(2026, 12, 21), lcg(2));
  assert.equal(Rules.setBoss(s, 'y', ['1'], at(2026, 12, 21)), true);
});

// ---------- 0.3 장비와 직업 ----------
const ItemData = require('../js/items.js');
const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

test('장비 목록: id가 겹치지 않고 칸·등급이 올바르다', () => {
  const ids = ItemData.ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const it of ItemData.ITEMS) {
    assert.ok(['weapon', 'armor', 'charm'].includes(it.slot), it.id);
    assert.ok(['common', 'rare', 'epic'].includes(it.rarity), it.id);
    assert.ok(Number.isInteger(it.xp) && Number.isInteger(it.gold) && it.xp + it.gold > 0, it.id);
  }
  for (const slot of ['weapon', 'armor', 'charm']) for (const r of ['common', 'rare', 'epic']) {
    assert.ok(ItemData.ITEMS.some((i) => i.slot === slot && i.rarity === r), `${slot}/${r}`);
  }
});
test('newState: 나무 검을 들고 시작하고 직업은 없다', () => {
  const s = Rules.newState('a', '', at(2026, 12, 14));
  assert.deepEqual(s.inventory, ['w1']);
  assert.deepEqual(s.equipped, { weapon: 'w1', armor: null, charm: null });
  assert.equal(s.job, null);
});
test('equip: 가진 장비만 장착되고 칸은 장비 종류를 따른다', () => {
  const s = fresh();
  assert.equal(Rules.equip(s, 'a5'), false);
  s.inventory.push('a5');
  assert.equal(Rules.equip(s, 'a5'), true);
  assert.equal(s.equipped.armor, 'a5');
  assert.equal(Rules.equip(s, 'nope'), false);
  Rules.unequip(s, 'armor');
  assert.equal(s.equipped.armor, null);
});
test('장비 보너스: 받은 만큼 정확히 되돌린다', () => {
  const s = fresh();
  s.inventory.push('w5', 'a5');
  Rules.equip(s, 'w5');
  Rules.equip(s, 'a5');
  const b = Rules.bonuses(s, s.today.quests[1]);
  assert.deepEqual(b, { xpPct: 15, goldPct: 15 });
  const before = clone(s);
  const r = Rules.toggleQuest(s, s.today.quests[1].id);
  assert.equal(r.xp, 23);
  assert.equal(r.gold, 23);
  assert.equal(s.totalXp, 23);
  Rules.unequip(s, 'weapon');
  Rules.unequip(s, 'armor');
  const u = Rules.toggleQuest(s, s.today.quests[1].id);
  assert.equal(u.ok, true);
  assert.equal(s.totalXp, 0);
  assert.equal(s.gold, 0);
  assert.equal(before.today.quests[1].gotXp, 0);
});
test('전리품: 보스는 반드시 희귀 이상을 떨어뜨린다', () => {
  const s = fresh();
  Rules.setBoss(s, 'x', ['1'], at(2026, 12, 14));
  const r = Rules.toggleBossStep(s, 0, seq(0.5, 0.5));
  assert.equal(r.defeated, true);
  assert.ok(r.drop && ['rare', 'epic'].includes(r.drop.rarity));
  assert.ok(s.inventory.includes(r.drop.id));
});
test('퀘스트를 깨는 것만으로는 전리품이 나오지 않는다 (전리품은 몬스터가 준다)', () => {
  const s = fresh();
  const r = Rules.toggleQuest(s, s.today.quests[1].id, seq(0, 0, 0));
  assert.equal(r.drop, null);
  assert.deepEqual(s.inventory, ['w1']);
});
test('직업: 한 스탯이 3이 되면 열리고, 그 스탯 퀘스트에 EXP +10%', () => {
  const s = fresh();
  s.inventory = [];
  s.equipped.weapon = null;
  const q = s.today.quests[1];
  s.statPoints[q.stat] = 9;
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.jobChange, q.stat);
  assert.equal(s.job, q.stat);
  assert.equal(r.xp, 20, '전직하는 순간의 퀘스트에는 아직 보너스가 없다');
  assert.deepEqual(Rules.bonuses(s, { stat: q.stat, diff: 1 }), { xpPct: 10, goldPct: 0 });
  const other = QuestData.STATS.find((x) => x.id !== q.stat).id;
  assert.deepEqual(Rules.bonuses(s, { stat: other, diff: 1 }), { xpPct: 0, goldPct: 0 });
});
test('직업: 다른 스탯이 확실히 앞설 때만 바뀐다', () => {
  const s = fresh();
  s.job = 'body';
  s.statPoints.body = 12;
  s.statPoints.mind = 12;
  assert.equal(Rules.updateJob(s), null);
  s.statPoints.mind = 13;
  assert.equal(Rules.updateJob(s), 'mind');
});
test('title: 레벨 등급과 직업을 합친다', () => {
  const s = fresh();
  assert.equal(Rules.title(s), '견습 모험가');
  s.totalXp = 250;
  assert.equal(Rules.title(s), '모험가');
  s.job = 'mind';
  assert.equal(Rules.title(s), '마법사');
  s.totalXp = 100000;
  assert.equal(Rules.title(s), '전설의 마법사');
});

// ---------- 0.4 오늘 할 일, 고정 몬스터, 일기 ----------
test('새 하루: 추천 3마리는 kind pick, 계획 전 상태', () => {
  const s = fresh();
  assert.deepEqual(s.today.quests.map((q) => q.kind), ['pick', 'pick', 'pick']);
  assert.equal(s.today.planned, false);
  assert.deepEqual(s.today.leftover, []);
  Rules.finishPlanning(s);
  assert.equal(s.today.planned, true);
});
test('addTodo: 오늘 목록에 몬스터로 들어가고 깨면 보상을 받는다', () => {
  const s = fresh();
  assert.equal(Rules.addTodo(s, '  방 청소  ', 'life', 1), true);
  const q = s.today.quests[3];
  assert.equal(q.kind, 'todo');
  assert.equal(q.title, '방 청소');
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.ok, true);
  assert.equal(r.xp, 20);
  assert.equal(s.history[s.today.dayKey], 1);
  assert.equal(Rules.addTodo(s, '', 'life', 1), false);
  assert.equal(Rules.addTodo(s, 'x', 'nope', 1), false);
  assert.equal(Rules.addTodo(s, 'x', 'life', 9), false);
});
test('addTodo: 하루 10개까지', () => {
  const s = fresh();
  for (let i = 0; i < Rules.MAX_TODOS; i++) assert.equal(Rules.addTodo(s, 'x' + i, 'life', 0), true);
  assert.equal(Rules.addTodo(s, '하나 더', 'life', 0), false);
});
test('removeTodo: 안 깬 할 일만 지워진다, 추천은 못 지운다', () => {
  const s = fresh();
  Rules.addTodo(s, 'a', 'life', 0);
  Rules.addTodo(s, 'b', 'life', 0);
  const [a, b] = s.today.quests.slice(3);
  Rules.toggleQuest(s, a.id);
  assert.equal(Rules.removeTodo(s, a.id), false);
  assert.equal(Rules.removeTodo(s, b.id), true);
  assert.equal(Rules.removeTodo(s, s.today.quests[0].id), false);
  assert.equal(s.today.quests.length, 4);
});
test('고정 몬스터: 추가하면 오늘 바로 나오고 매일 다시 나온다', () => {
  const s = fresh();
  assert.equal(Rules.addRoutine(s, '물 마시기', 'body', 0), true);
  assert.equal(s.routines.length, 1);
  const today = s.today.quests.find((q) => q.kind === 'routine');
  assert.equal(today.title, '물 마시기');
  Rules.toggleQuest(s, today.id);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  const again = s.today.quests.filter((q) => q.kind === 'routine');
  assert.equal(again.length, 1);
  assert.equal(again[0].done, false);
  assert.equal(again[0].title, '물 마시기');
  assert.deepEqual(s.today.quests.map((q) => q.kind), ['pick', 'pick', 'pick', 'routine']);
});
test('고정 몬스터: 8개까지, 지우면 내일부터 안 나온다 (오늘 깬 것은 남는다)', () => {
  const s = fresh();
  for (let i = 0; i < Rules.MAX_ROUTINES; i++) assert.equal(Rules.addRoutine(s, 'r' + i, 'life', 0), true);
  assert.equal(Rules.addRoutine(s, '하나 더', 'life', 0), false);
  const [a, b] = s.routines;
  Rules.toggleQuest(s, a.id);
  Rules.removeRoutine(s, a.id);
  Rules.removeRoutine(s, b.id);
  assert.equal(s.routines.length, Rules.MAX_ROUTINES - 2);
  assert.ok(s.today.quests.some((q) => q.id === a.id), '오늘 깬 것은 남는다');
  assert.ok(!s.today.quests.some((q) => q.id === b.id));
  assert.equal(s.history[s.today.dayKey], 1);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  assert.ok(!s.today.quests.some((q) => q.id === a.id));
});
test('바꾸기는 추천 몬스터만 된다', () => {
  const s = fresh();
  Rules.addTodo(s, 'a', 'life', 1);
  Rules.addRoutine(s, 'b', 'life', 1);
  assert.equal(Rules.rerollQuest(s, s.today.quests[3].id, lcg(1)), false);
  assert.equal(Rules.rerollQuest(s, s.today.quests[4].id, lcg(1)), false);
  assert.equal(Rules.rerollQuest(s, s.today.quests[1].id, lcg(1)), true);
  assert.equal(s.today.quests[1].kind, 'pick');
});
test('어제 못 한 할 일은 다음 날 "남은 것"으로 넘어온다 (자동으로 다시 넣지는 않는다)', () => {
  const s = fresh();
  Rules.addTodo(s, '한 것', 'life', 0);
  Rules.addTodo(s, '못 한 것', 'mind', 2);
  Rules.toggleQuest(s, s.today.quests[3].id);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  assert.deepEqual(s.today.leftover, [{ title: '못 한 것', stat: 'mind', diff: 2 }]);
  assert.equal(s.today.quests.filter((q) => q.kind === 'todo').length, 0);
  assert.equal(Rules.takeLeftover(s, 0), true);
  assert.deepEqual(s.today.leftover, []);
  assert.equal(s.today.quests[3].title, '못 한 것');
  assert.equal(Rules.takeLeftover(s, 0), false);
});
test('난이도 조절은 추천 몬스터만 센다 (고정·할 일을 많이 해도 추천이 어려워지지 않는다)', () => {
  const s = fresh();
  for (let d = 14; d <= 16; d++) {
    for (let i = 0; i < 4; i++) Rules.addTodo(s, 't' + i, 'life', 0);
    s.today.quests.filter((q) => q.kind === 'todo').forEach((q) => Rules.toggleQuest(s, q.id));
    assert.equal(Rules.startDay(s, at(2026, 12, d + 1), lcg(d)).tierChange, 0);
  }
  assert.equal(s.tier, 1);
});
test('난이도 조절: 추천 3마리를 3일 연속 다 잡으면 올라간다', () => {
  const s = fresh();
  let change = 0;
  for (let d = 14; d <= 16; d++) {
    s.today.quests.forEach((q) => Rules.toggleQuest(s, q.id));
    change = Rules.startDay(s, at(2026, 12, d + 1), lcg(d)).tierChange;
  }
  assert.equal(change, 1);
});
test('일기: 저장되고, 하루 한 번만 EXP를 받는다', () => {
  const s = fresh();
  const r = Rules.setJournal(s, '  오늘은 산책을 했다  ');
  assert.equal(r.ok, true);
  assert.equal(r.xp, Rules.JOURNAL_XP);
  assert.equal(s.journal[s.today.dayKey], '오늘은 산책을 했다');
  assert.equal(s.totalXp, Rules.JOURNAL_XP);
  assert.equal(Rules.setJournal(s, '고쳐 씀').xp, 0);
  assert.equal(s.journal[s.today.dayKey], '고쳐 씀');
  assert.equal(s.totalXp, Rules.JOURNAL_XP);
});
test('일기: 비우면 지워지고 EXP는 그대로, 너무 길면 거부', () => {
  const s = fresh();
  Rules.setJournal(s, 'a');
  assert.equal(Rules.setJournal(s, '   ').ok, true);
  assert.equal(s.today.dayKey in s.journal, false);
  assert.equal(s.totalXp, Rules.JOURNAL_XP);
  assert.equal(Rules.setJournal(s, 'x').xp, 0, '지웠다 다시 써도 두 번 받지 않는다');
  assert.equal(Rules.setJournal(s, 'x'.repeat(Rules.JOURNAL_MAX + 1)).ok, false);
  assert.equal(Rules.setJournal(s, 5).ok, false);
  assert.equal(Rules.setJournal(s, '').xp, 0);
});
test('일기: 빈 글로는 EXP를 받지 못한다', () => {
  const s = fresh();
  assert.equal(Rules.setJournal(s, '  ').xp, 0);
  assert.equal(s.totalXp, 0);
  assert.equal(Rules.setJournal(s, '썼다').xp, Rules.JOURNAL_XP);
});

// ---------- 0.6 공격권과 필드 몬스터 ----------
test('새 기록: 공격권 1개와 첫 몬스터로 시작한다', () => {
  const s = fresh();
  assert.equal(s.tickets, 1);
  assert.equal(s.kills, 0);
  const f = Rules.fieldInfo(s);
  assert.deepEqual([f.level, f.zone, f.hp, f.max], [1, 1, 80, 80]);
  assert.equal(f.name, QuestData.ZONES[0].monsters[0].name);
});
test('퀘스트를 끝내면 공격권 1개, 되돌리면 돌려준다', () => {
  const s = fresh();
  const q = s.today.quests[1];
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.ticket, 1);
  assert.equal(s.tickets, 2);
  assert.equal(Rules.toggleQuest(s, q.id).ok, true);
  assert.equal(s.tickets, 1);
});
test('이미 쓴 공격권은 되돌릴 수 없다', () => {
  const s = fresh();
  s.tickets = 0;
  const q = s.today.quests[1];
  Rules.toggleQuest(s, q.id);
  Rules.attack(s, seq(0.99));
  assert.equal(s.tickets, 0);
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.ok, false);
  assert.match(r.reason, /공격권/);
  assert.equal(q.done, true);
});
test('attack: 공격권을 쓰고 피해를 준다, 체력은 남는다', () => {
  const s = fresh();
  s.equipped.weapon = null;
  assert.equal(Rules.attackDamage(s), 40);
  const r = Rules.attack(s, seq(0.99));
  assert.equal(r.ok, true);
  assert.equal(r.damage, 40);
  assert.equal(r.killed, false);
  assert.equal(s.tickets, 0);
  assert.equal(Rules.fieldInfo(s).hp, 40);
  assert.equal(Rules.attack(s, seq(0.99)).ok, false, '공격권이 없으면 못 한다');
  assert.equal(Rules.fieldInfo(s).hp, 40);
});
test('attack: 무기와 레벨이 피해를 올린다', () => {
  const s = fresh();
  s.equipped.weapon = null;
  s.inventory.push('w5');
  Rules.equip(s, 'w5');
  assert.equal(Rules.attackDamage(s), 40 + 15 * 2);
  s.totalXp = 100;
  assert.equal(Rules.attackDamage(s), 40 + 15 * 2 + 2);
});
test('attack: 쓰러뜨리면 보상을 받고 다음 몬스터가 나온다', () => {
  const s = fresh();
  s.equipped.weapon = null;
  s.tickets = 2;
  Rules.attack(s, seq(0.99));
  const r = Rules.attack(s, seq(0.99));
  assert.equal(r.killed, true);
  assert.equal(r.xp, Rules.KILL_XP);
  assert.equal(r.gold, Rules.KILL_GOLD);
  assert.equal(r.drop, null);
  assert.equal(s.totalXp, Rules.KILL_XP);
  assert.equal(s.gold, Rules.KILL_GOLD);
  assert.equal(s.kills, 1);
  const f = Rules.fieldInfo(s);
  assert.deepEqual([f.level, f.hp, f.max], [2, 100, 100]);
  assert.notEqual(f.name, r.monster.name);
});
test('attack: 쓰러뜨릴 때 운이 좋으면 안 가진 장비가 떨어진다', () => {
  const s = fresh();
  s.tickets = 2;
  Rules.attack(s, seq(0, 0, 0));
  const r = Rules.attack(s, seq(0, 0, 0));
  assert.equal(r.killed, true);
  assert.ok(r.drop);
  assert.ok(s.inventory.includes(r.drop.id));
  assert.notEqual(r.drop.id, 'w1');
});
test('필드 몬스터: 5마리마다 구역이 바뀌고 체력은 240까지만 오른다', () => {
  const s = fresh();
  s.field = { index: 5, hp: 1 };
  assert.equal(Rules.fieldInfo(s).zone, 2);
  s.field = { index: 40, hp: 1 };
  assert.equal(Rules.fieldInfo(s).max, 240);
});
test('전투 기록은 최근 5줄만 남는다', () => {
  const s = fresh();
  s.tickets = 9;
  for (let i = 0; i < 9; i++) Rules.attack(s, seq(0.99));
  assert.equal(s.battleLog.length, 5);
  assert.ok(s.battleLog.every((x) => typeof x === 'string'));
});

// ---------- 0.7 시간 직접 입력, 날짜별 기록 ----------
test('diffForMinutes: 적은 시간에 따라 크기가 정해진다', () => {
  assert.deepEqual([1, 5, 6, 15, 16, 40, 41, 600].map(Rules.diffForMinutes), [0, 0, 1, 1, 2, 2, 3, 3]);
});
test('addTodo: 시간을 분으로 직접 적으면 그대로 남고 보상은 크기를 따른다', () => {
  const s = fresh();
  s.equipped.weapon = null;
  assert.equal(Rules.addTodo(s, '산책', 'body', Rules.diffForMinutes(25), 25), true);
  const q = s.today.quests[3];
  assert.equal(q.minutes, 25);
  assert.equal(q.diff, 2);
  assert.equal(Rules.toggleQuest(s, q.id).xp, 30);
  for (const bad of [0, -5, 1.5, 601, '10', NaN]) assert.equal(Rules.addTodo(s, 'x', 'body', 1, bad), false, String(bad));
  assert.equal(Rules.addTodo(s, '시간 없이', 'body', 1), true);
  assert.equal('minutes' in s.today.quests[4], false);
});
test('고정 퀘스트와 남은 할 일도 적은 시간을 기억한다', () => {
  const s = fresh();
  Rules.addRoutine(s, '스트레칭', 'body', Rules.diffForMinutes(7), 7);
  Rules.addTodo(s, '못 한 것', 'mind', Rules.diffForMinutes(50), 50);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  assert.equal(s.today.quests.find((q) => q.kind === 'routine').minutes, 7);
  assert.deepEqual(s.today.leftover, [{ title: '못 한 것', stat: 'mind', diff: 3, minutes: 50 }]);
  Rules.takeLeftover(s, 0);
  assert.equal(s.today.quests.find((q) => q.kind === 'todo').minutes, 50);
});
test('하루가 넘어가면 그날 끝낸 퀘스트가 날짜별 기록으로 남는다', () => {
  const s = fresh();
  Rules.addTodo(s, '방 청소', 'life', 1);
  Rules.toggleQuest(s, s.today.quests[0].id);
  Rules.toggleQuest(s, s.today.quests[3].id);
  assert.deepEqual(s.days, {});
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  const d = s.days['2026-12-14'];
  assert.equal(d.total, 4);
  assert.equal(d.done.length, 2);
  assert.deepEqual(d.done[1], { title: '방 청소', stat: 'life', kind: 'todo' });
});
test('dayView: 오늘은 지금 상태를, 지난 날은 남겨 둔 기록을 보여 준다', () => {
  const s = fresh();
  Rules.toggleQuest(s, s.today.quests[0].id);
  Rules.setJournal(s, '첫날');
  let v = Rules.dayView(s, '2026-12-14');
  assert.deepEqual([v.count, v.total, v.done.length, v.journal, v.known], [1, 3, 1, '첫날', true]);
  Rules.startDay(s, at(2026, 12, 16), lcg(2));
  v = Rules.dayView(s, '2026-12-14');
  assert.deepEqual([v.count, v.total, v.done.length, v.journal, v.known], [1, 3, 1, '첫날', true]);
  v = Rules.dayView(s, '2026-12-15');
  assert.deepEqual([v.count, v.done.length, v.journal, v.known], [0, 0, '', false]);
});
test('dayView: 그날 산 보상도 보여 준다', () => {
  const s = fresh();
  s.gold = 100;
  Rules.buyReward(s, 'r1', at(2026, 12, 14));
  assert.deepEqual(Rules.dayView(s, '2026-12-14').purchases, [{ title: '게임 1시간', price: 50 }]);
});

// ---------- 0.8 구역, 구역 보스, 주간 돌아보기 ----------
test('구역: 네 마리 뒤에 구역 보스가 나오고, 보스는 체력이 1.5배다', () => {
  const s = fresh();
  s.field = { index: 3, hp: 1 };
  let f = Rules.fieldInfo(s);
  assert.deepEqual([f.zone, f.slot, f.isBoss, f.max], [1, 4, false, 140]);
  s.field = { index: 4, hp: 1 };
  f = Rules.fieldInfo(s);
  assert.deepEqual([f.zone, f.slot, f.isBoss, f.max], [1, 5, true, 240]);
  assert.equal(f.name, QuestData.ZONES[0].boss.name);
  s.field = { index: 5, hp: 1 };
  f = Rules.fieldInfo(s);
  assert.deepEqual([f.zone, f.slot, f.isBoss, f.zoneName, f.theme], [2, 1, false, QuestData.ZONES[1].name, QuestData.ZONES[1].theme]);
  s.field = { index: 49, hp: 1 };
  assert.equal(Rules.fieldInfo(s).max, 360);
});
test('구역: 다섯 구역을 다 돌면 처음 구역이 2회차로 돌아온다', () => {
  const s = fresh();
  s.field = { index: 25, hp: 1 };
  const f = Rules.fieldInfo(s);
  assert.equal(f.zone, 6);
  assert.match(f.zoneName, /2회차/);
  assert.ok(f.zoneName.startsWith(QuestData.ZONES[0].name));
});
test('구역 보스를 잡으면 보상이 두 배고 희귀 이상 장비를 반드시 준다', () => {
  const s = fresh();
  s.field = { index: 4, hp: 1 };
  const r = Rules.attack(s, seq(0.5, 0.5));
  assert.equal(r.killed, true);
  assert.equal(r.zoneCleared, true);
  assert.equal(r.xp, Rules.KILL_XP * 2);
  assert.equal(r.gold, Rules.KILL_GOLD * 2);
  assert.ok(r.drop && ['rare', 'epic'].includes(r.drop.rarity));
  assert.equal(Rules.fieldInfo(s).zone, 2);
});
test('구역 자료: 몬스터 그림이 있고 색 바꿈이 그 그림의 색만 건드린다', () => {
  const Sprites = require('../js/sprites.js');
  assert.equal(QuestData.ZONES.length, 5);
  const names = new Set();
  for (const z of QuestData.ZONES) {
    assert.equal(z.monsters.length, 4, z.name);
    for (const m of z.monsters.concat([z.boss])) {
      assert.ok(Sprites.GRIDS[m.sprite], m.name);
      assert.ok(!names.has(m.name), `이름 중복: ${m.name}`);
      names.add(m.name);
      const used = new Set(Sprites.GRIDS[m.sprite].join(''));
      for (const ch of Object.keys(m.colors || {})) assert.ok(used.has(ch), `${m.name}: ${ch}`);
    }
  }
});
test('잡은 몬스터는 날짜별로도 남는다', () => {
  const s = fresh();
  s.field.hp = 1;
  Rules.attack(s, seq(0.99));
  assert.equal(s.today.kills, 1);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  assert.equal(s.days['2026-12-14'].kills, 1);
  assert.equal(s.today.kills, 0);
});
test('weekReview: 한 주의 퀘스트·몬스터·스탯·일기를 모은다', () => {
  const s = fresh(); // 2026-12-14 월요일
  const q = s.today.quests[1];
  Rules.toggleQuest(s, q.id);
  Rules.addTodo(s, '산책', q.stat, 1);
  Rules.toggleQuest(s, s.today.quests[3].id);
  Rules.setJournal(s, '월요일 일기');
  s.field.hp = 1;
  Rules.attack(s, seq(0.99));
  Rules.startDay(s, at(2026, 12, 16), lcg(2));
  Rules.toggleQuest(s, s.today.quests[0].id);
  const w = Rules.weekReview(s, '2026-12-14');
  assert.equal(w.start, '2026-12-14');
  assert.equal(w.end, '2026-12-20');
  assert.equal(w.quests, 3);
  assert.equal(w.activeDays, 2);
  assert.equal(w.kills, 1);
  assert.equal(w.topStat, q.stat);
  assert.equal(w.stats[q.stat] >= 2, true);
  assert.deepEqual(w.days.map((d) => d.state), ['done', 'rest', 'done', 'future', 'future', 'future', 'future']);
  assert.deepEqual(w.journals, [{ key: '2026-12-14', text: '월요일 일기' }]);
});
test('weekReview: 아무것도 안 한 주는 0으로 나온다', () => {
  const s = fresh();
  const w = Rules.weekReview(s, '2026-12-07');
  assert.deepEqual([w.quests, w.activeDays, w.kills, w.topStat], [0, 0, 0, null]);
  assert.ok(w.days.every((d) => d.state === 'before'));
});
test('weekStart: 그 날이 속한 주의 월요일', () => {
  assert.equal(Rules.weekStart('2026-12-14'), '2026-12-14');
  assert.equal(Rules.weekStart('2026-12-20'), '2026-12-14');
  assert.equal(Rules.weekStart('2026-12-21'), '2026-12-21');
});
test('reviewPending: 새 주가 되면 지난주 돌아보기가 한 번 준비된다', () => {
  const s = fresh();
  Rules.toggleQuest(s, s.today.quests[0].id);
  assert.equal(Rules.reviewPending(s), null, '같은 주에는 없다');
  Rules.startDay(s, at(2026, 12, 21), lcg(2));
  assert.equal(Rules.reviewPending(s), '2026-12-14');
  Rules.markReviewSeen(s, '2026-12-14');
  assert.equal(Rules.reviewPending(s), null);
});
test('reviewPending: 쉬어 간 주는 알리지 않는다', () => {
  const s = fresh();
  Rules.startDay(s, at(2026, 12, 21), lcg(2));
  assert.equal(Rules.reviewPending(s), null);
});

// ---------- 0.9 알림 ----------
test('알림 시각: HH:MM만 받는다', () => {
  const s = fresh();
  assert.equal(s.remindAt, null);
  assert.equal(Rules.setRemindAt(s, '20:30'), true);
  assert.equal(s.remindAt, '20:30');
  for (const bad of ['24:00', '8:00', '08:60', 'abc', 830, '']) assert.equal(Rules.setRemindAt(s, bad), false, String(bad));
  assert.equal(s.remindAt, '20:30');
  assert.equal(Rules.setRemindAt(s, null), true);
  assert.equal(s.remindAt, null);
});
test('고정 퀘스트에 알림 시각을 붙이고 뗄 수 있다', () => {
  const s = fresh();
  Rules.addRoutine(s, '일어나기', 'life', 0);
  const id = s.routines[0].id;
  assert.equal(Rules.setRoutineTime(s, id, '08:00'), true);
  assert.equal(s.routines[0].at, '08:00');
  assert.equal(Rules.setRoutineTime(s, id, '25:00'), false);
  assert.equal(Rules.setRoutineTime(s, 'nope', '08:00'), false);
  assert.equal(Rules.setRoutineTime(s, id, null), true);
  assert.equal('at' in s.routines[0], false);
});
test('reminders: 하루 알림과 고정 퀘스트 알림을 모으고, 이미 한 것은 done으로 표시한다', () => {
  const s = fresh();
  Rules.addRoutine(s, '일어나기', 'life', 0);
  Rules.addRoutine(s, '물 마시기', 'body', 0);
  Rules.setRoutineTime(s, s.routines[0].id, '08:00');
  Rules.setRemindAt(s, '20:00');
  let r = Rules.reminders(s);
  assert.equal(r.dayKey, '2026-12-14');
  assert.deepEqual(r.items.map((i) => [i.id, i.at, i.done]), [['daily', '20:00', false], [s.routines[0].id, '08:00', false]]);
  assert.match(r.items[1].body, /일어나기/);
  Rules.toggleQuest(s, s.routines[0].id);
  r = Rules.reminders(s);
  assert.deepEqual(r.items.map((i) => i.done), [true, true], '하나라도 했으면 하루 알림도 쉰다');
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  assert.deepEqual(Rules.reminders(s).items.map((i) => i.done), [false, false]);
});
test('reminders: 아무것도 안 정했으면 비어 있다', () => {
  assert.deepEqual(Rules.reminders(fresh()).items, []);
});

// ---------- 0.11 내 페이스, 이름, 쉬는 기간 ----------
test('하루 시작 시각을 바꾸면 날이 그 시각에 넘어간다', () => {
  const s = fresh();
  assert.deepEqual(s.pace, { dayStart: 4, picks: 3, skip: [] });
  assert.equal(Rules.setPace(s, { dayStart: 7 }), true);
  assert.equal(Rules.startDay(s, new Date(2026, 11, 15, 6, 59), lcg(2)).newDay, false);
  assert.equal(Rules.startDay(s, new Date(2026, 11, 15, 7, 0), lcg(2)).newDay, true);
  assert.equal(s.today.dayKey, '2026-12-15');
  for (const bad of [-1, 13, 2.5, '4']) assert.equal(Rules.setPace(s, { dayStart: bad }), false, String(bad));
});
test('하루 시작 시각을 늦춰도 오늘이 어제로 돌아가지 않는다', () => {
  const s = fresh(new Date(2026, 11, 14, 5, 0));
  Rules.setPace(s, { dayStart: 8 });
  assert.equal(Rules.startDay(s, new Date(2026, 11, 14, 5, 30), lcg(2)).newDay, false);
  assert.equal(s.today.dayKey, '2026-12-14');
});
test('추천 퀘스트 개수를 1~5개로 고를 수 있다', () => {
  for (const n of [1, 2, 3, 4, 5]) {
    const s = fresh();
    assert.equal(Rules.setPace(s, { picks: n }), true);
    Rules.startDay(s, at(2026, 12, 15), lcg(n));
    const picks = s.today.quests.filter((q) => q.kind === 'pick');
    assert.equal(picks.length, n, `picks ${n}`);
    assert.equal(new Set(picks.map((q) => q.id)).size, n);
    assert.equal(picks[0].diff, 0);
    for (const q of picks) assert.equal(Rules.rerollQuest(s, q.id, lcg(7)), true, `reroll ${n}`);
  }
  const s = fresh();
  for (const bad of [0, 6, 1.5]) assert.equal(Rules.setPace(s, { picks: bad }), false);
});
test('뺀 스탯의 퀘스트는 추천에 나오지 않는다', () => {
  const s = fresh();
  assert.equal(Rules.setPace(s, { skip: ['social', 'mind'] }), true);
  for (let d = 15; d < 25; d++) {
    Rules.startDay(s, at(2026, 12, d), lcg(d));
    for (const q of s.today.quests) {
      assert.ok(!['social', 'mind'].includes(q.stat), q.title);
      Rules.rerollQuest(s, q.id, lcg(d + 3));
    }
    for (const q of s.today.quests) assert.ok(!['social', 'mind'].includes(q.stat), q.title);
  }
  assert.equal(Rules.setPace(s, { skip: ['body', 'mind', 'skill', 'life', 'social'] }), false, '하나는 남겨야 한다');
  assert.equal(Rules.setPace(s, { skip: ['nope'] }), false);
  assert.equal(Rules.setPace(s, { skip: ['body', 'mind', 'skill', 'life'] }), true);
  Rules.setPace(s, { picks: 5 });
  Rules.startDay(s, at(2026, 12, 26), lcg(3));
  assert.equal(s.today.quests.filter((q) => q.kind === 'pick').length, 5);
  assert.ok(s.today.quests.every((q) => q.stat === 'social'));
});
test('추천 개수에 맞춰 난이도가 오르내린다', () => {
  const s = fresh();
  Rules.setPace(s, { picks: 1 });
  for (let d = 15; d <= 18; d++) {
    Rules.startDay(s, at(2026, 12, d), lcg(d));
    completeAll(s);
  }
  assert.equal(s.tier, 2, '하나씩 다 했으면 오른다');
});
test('이름을 바꿀 수 있다', () => {
  const s = fresh();
  assert.equal(Rules.rename(s, '  새 이름  '), true);
  assert.equal(s.name, '새 이름');
  for (const bad of ['', '   ', 'x'.repeat(13), 5]) assert.equal(Rules.rename(s, bad), false);
  assert.equal(s.name, '새 이름');
});
test('쉬는 기간: 그동안은 알림이 없고 연속 기록이 끊기지 않는다', () => {
  const s = fresh();
  Rules.setRemindAt(s, '20:00');
  Rules.toggleQuest(s, s.today.quests[0].id);
  Rules.startDay(s, at(2026, 12, 15), lcg(2));
  Rules.toggleQuest(s, s.today.quests[0].id);
  assert.equal(Rules.currentStreak(s), 2);
  Rules.startDay(s, at(2026, 12, 16), lcg(2));
  assert.equal(Rules.startRest(s, 3), true);
  assert.deepEqual(Rules.restInfo(s), { from: '2026-12-16', to: '2026-12-18', daysLeft: 3 });
  assert.deepEqual(Rules.reminders(s).items, []);
  Rules.startDay(s, at(2026, 12, 18), lcg(2));
  assert.equal(Rules.restInfo(s).daysLeft, 1);
  Rules.startDay(s, at(2026, 12, 19), lcg(2));
  assert.equal(Rules.restInfo(s), null);
  assert.equal(Rules.reminders(s).items.length, 1);
  Rules.toggleQuest(s, s.today.quests[0].id);
  assert.equal(Rules.currentStreak(s), 3, '쉰 날은 건너뛰고 이어진다');
  assert.equal(Rules.isRestDay(s, '2026-12-17'), true);
  assert.equal(Rules.isRestDay(s, '2026-12-19'), false);
});
test('쉬는 기간: 일찍 끝낼 수 있고, 1~30일만 받는다', () => {
  const s = fresh();
  for (const bad of [0, 31, 2.5, '3']) assert.equal(Rules.startRest(s, bad), false);
  Rules.startRest(s, 5);
  assert.equal(Rules.startRest(s, 2), false, '쉬는 중에는 또 시작하지 않는다');
  Rules.endRest(s);
  assert.equal(Rules.restInfo(s), null);
  assert.equal(Rules.isRestDay(s, '2026-12-14'), false, '시작한 날 바로 끝내면 기록에 남지 않는다');
  Rules.startRest(s, 5);
  Rules.startDay(s, at(2026, 12, 16), lcg(2));
  Rules.endRest(s);
  assert.equal(Rules.restInfo(s), null);
  assert.equal(Rules.isRestDay(s, '2026-12-15'), true);
  assert.equal(Rules.isRestDay(s, '2026-12-16'), false);
});

// ---------- 0.17: 작게 쪼개기, 집중 타이머 ----------
const withTodo = (minutes = 30) => {
  const s = fresh(at(2026, 12, 14));
  Rules.addTodo(s, '방 청소', 'life', Rules.diffForMinutes(minutes), minutes);
  return { s, q: s.today.quests.find((x) => x.kind === 'todo') };
};
test('추천 퀘스트마다 2분짜리 첫 조각이 있다 (이미 2분인 것은 빼고)', () => {
  for (const q of QuestData.POOL) assert.equal(typeof q.small === 'string' && q.small.length <= 40, q.diff > 0, q.title);
});
test('shrinkQuest: 추천은 준비된 조각으로, 되돌리면 처음과 똑같다', () => {
  const s = fresh(at(2026, 12, 14));
  const q = s.today.quests.find((x) => x.diff > 0);
  const before = { ...q };
  assert.equal(Rules.shrinkQuest(s, q.id), true);
  assert.equal(q.title, QuestData.POOL.find((x) => x.id === q.id).small);
  assert.equal(q.diff, 0);
  assert.equal(Rules.shrinkQuest(s, q.id), false); // 두 번은 안 된다
  assert.equal(Rules.rerollQuest(s, q.id, lcg(3)), false);
  assert.equal(Rules.restoreQuest(s, q.id), true);
  assert.deepEqual(q, before);
});
test('shrinkQuest: 내 할 일은 첫 조각을 정해야 하고, 공격권은 똑같이 1개', () => {
  const { s, q } = withTodo();
  assert.equal(Rules.shrinkQuest(s, q.id), false);
  assert.equal(Rules.shrinkQuest(s, q.id, '  '), false);
  assert.equal(Rules.shrinkQuest(s, q.id, '바닥에 있는 것만'), true);
  assert.deepEqual(q.from, { title: '방 청소', diff: 2, minutes: 30 });
  const tickets = s.tickets;
  const r = Rules.toggleQuest(s, q.id);
  assert.equal(r.xp, 5);
  assert.equal(s.tickets, tickets + 1);
  assert.equal(Rules.restoreQuest(s, q.id), false); // 끝낸 뒤에는 되돌리기부터
});
test('2분짜리와 끝낸 퀘스트는 쪼개지 않는다', () => {
  const { s, q } = withTodo(2);
  assert.equal(Rules.shrinkQuest(s, q.id, '더 작게'), false);
  const b = withTodo();
  Rules.toggleQuest(b.s, b.q.id);
  assert.equal(Rules.shrinkQuest(b.s, b.q.id, '더 작게'), false);
});
test('쪼갠 할 일을 못 하면 다음 날 원래 크기로 남고, 끝내면 원래 이름도 기록된다', () => {
  const a = withTodo();
  Rules.shrinkQuest(a.s, a.q.id, '바닥만 보기');
  Rules.startDay(a.s, at(2026, 12, 15), lcg(2));
  assert.deepEqual(a.s.today.leftover, [{ title: '방 청소', stat: 'life', diff: 2, minutes: 30 }]);
  const b = withTodo();
  Rules.shrinkQuest(b.s, b.q.id, '바닥만 보기');
  Rules.toggleQuest(b.s, b.q.id);
  Rules.startDay(b.s, at(2026, 12, 15), lcg(2));
  assert.deepEqual(b.s.days['2026-12-14'].done, [{ title: '바닥만 보기', stat: 'life', kind: 'todo', from: '방 청소' }]);
});
test('쪼개서 끝낸 날이 있으면 추천이 어려워지지 않는다', () => {
  const run = (shrinkDay) => {
    const s = fresh(at(2026, 12, 14));
    for (let d = 14; d <= 16; d++) {
      if (d > 14) Rules.startDay(s, at(2026, 12, d), lcg(d));
      if (d === shrinkDay) Rules.shrinkQuest(s, s.today.quests.find((q) => q.diff > 0).id);
      s.today.quests.forEach((q) => Rules.toggleQuest(s, q.id));
    }
    return Rules.startDay(s, at(2026, 12, 17), lcg(9)).tierChange;
  };
  assert.equal(run(null), 1);
  assert.equal(run(14), 0);
  assert.equal(run(16), 0);
});
test('집중 타이머: 시작, 멈춤, 이어서, 끝, 5분 더', () => {
  const { s, q } = withTodo(30);
  const t = (sec) => new Date(at(2026, 12, 14).getTime() + sec * 1000);
  assert.equal(Rules.focusInfo(s, t(0)), null);
  assert.equal(Rules.startFocus(s, q.id, t(0)), true);
  assert.deepEqual([Rules.focusInfo(s, t(60)).left, Rules.focusInfo(s, t(60)).running], [1740, true]);
  assert.equal(Rules.pauseFocus(s, t(60)), true);
  assert.equal(Rules.focusInfo(s, t(9000)).left, 1740); // 멈춘 동안은 줄지 않는다
  assert.equal(Rules.resumeFocus(s, t(9000)), true);
  assert.equal(Rules.focusInfo(s, t(9000 + 1739)).over, false);
  const end = t(9000 + 1740);
  assert.deepEqual([Rules.focusInfo(s, end).over, Rules.focusInfo(s, end).running], [true, false]);
  assert.equal(q.done, false); // 끝나도 저절로 완료되지는 않는다
  assert.equal(Rules.extendFocus(s, 5, end), true);
  assert.equal(Rules.focusInfo(s, end).left, 300);
});
test('집중 타이머: 그만둬도 잃는 것이 없고, 긴 일은 60분까지', () => {
  const { s, q } = withTodo(120);
  const before = JSON.stringify(s);
  Rules.startFocus(s, q.id, at(2026, 12, 14));
  assert.equal(s.focus.total, 3600);
  Rules.stopFocus(s);
  assert.equal(JSON.stringify(s), before);
  assert.equal(Rules.startFocus(s, 'nope', at(2026, 12, 14)), false);
});
test('집중 타이머는 완료, 쪼개기, 새 날에 사라진다', () => {
  const start = () => { const x = withTodo(); Rules.startFocus(x.s, x.q.id, at(2026, 12, 14)); return x; };
  const a = start(); Rules.toggleQuest(a.s, a.q.id); assert.equal(a.s.focus, null);
  const b = start(); Rules.shrinkQuest(b.s, b.q.id, '조금만'); assert.equal(b.s.focus, null);
  const c = start(); Rules.startDay(c.s, at(2026, 12, 15), lcg(2)); assert.equal(c.s.focus, null);
  const d = start(); Rules.removeTodo(d.s, d.q.id); assert.equal(Rules.focusInfo(d.s, at(2026, 12, 14)), null);
});
