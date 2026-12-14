const { test } = require('node:test');
const assert = require('node:assert');
require('../js/i18n.js').setLang('ko'); // 이 파일의 기대값은 한국어 문장이다
const Sprites = require('../js/sprites.js');
const QuestData = require('../js/quests.js');

test('모든 그림은 줄 길이가 같고 팔레트에 있는 글자만 쓴다', () => {
  for (const [name, grid] of Object.entries(Sprites.GRIDS)) {
    const w = grid[0].length;
    grid.forEach((row, j) => {
      assert.equal(row.length, w, `${name} ${j}번째 줄 길이`);
      for (const ch of row) assert.ok(ch === '.' || Sprites.PALETTE[ch], `${name} ${j}번째 줄의 '${ch}'`);
    });
  }
});
test('캐릭터와 몬스터는 16×16', () => {
  for (const name of ['hero', 'slime', 'ghost', 'bat', 'dust', 'shroom', 'boss', 'tent', 'sign', 'hat-body', 'hat-mind', 'hat-skill', 'hat-life', 'hat-social']) {
    assert.equal(Sprites.GRIDS[name].length, 16, name);
    assert.equal(Sprites.GRIDS[name][0].length, 16, name);
  }
});
test('heroTier: 레벨 1 견습, 3 (없음), 6 정예, 10 전설의', () => {
  assert.equal(Sprites.heroTier(1).rank, '견습 ');
  assert.equal(Sprites.heroTier(2).rank, '견습 ');
  assert.equal(Sprites.heroTier(3).rank, '');
  assert.equal(Sprites.heroTier(9).rank, '정예 ');
  assert.equal(Sprites.heroTier(25).rank, '전설의 ');
});
test('직업마다 모자 그림이 있다', () => {
  for (const s of QuestData.STATS) {
    assert.ok(QuestData.JOBS[s.id], s.id);
    assert.ok(Sprites.GRIDS['hat-' + s.id], s.id);
  }
});
test('스탯마다 몬스터가 있고 그림이 존재한다', () => {
  for (const s of QuestData.STATS) {
    const m = QuestData.MONSTERS[s.id];
    assert.ok(m && m.name, s.id);
    assert.ok(Sprites.GRIDS[m.sprite], m.sprite);
  }
  assert.equal(QuestData.monsterName({ stat: 'body', diff: 0 }), '꼬마 귀찮음 슬라임');
  assert.equal(QuestData.monsterName({ stat: 'body', diff: 1 }), '귀찮음 슬라임');
  assert.equal(QuestData.monsterName({ stat: 'mind', diff: 3 }), '거대한 멍함 유령');
});
