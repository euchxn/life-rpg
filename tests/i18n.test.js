const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I18n = require('../js/i18n.js');
const EN = require('../js/lang-en.js');
const QuestData = require('../js/quests.js');
const ItemData = require('../js/items.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const HANGUL = /[\uac00-\ud7a3]/;
const unquote = (s) => s.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');
// 화면 코드에서 L('...')과 T('...')로 감싼 글자
function wrapped(src) {
  const out = [];
  const re = /\b[LT]\('((?:[^'\\]|\\.)*)'/g;
  let m;
  while ((m = re.exec(src))) out.push(unquote(m[1]));
  return out;
}
// 자료와 규칙 파일: 주석을 뺀 나머지의 한글이 든 '...' 글자
function literals(src) {
  const code = src.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
  const out = [];
  const re = /'((?:[^'\\]|\\.)*)'/g;
  let m;
  while ((m = re.exec(code))) if (HANGUL.test(m[1])) out.push(unquote(m[1]));
  return out;
}

test('영어 사전: 화면에 나오는 글자가 빠짐없이 들어 있다', () => {
  const keys = new Set([
    ...wrapped(read('js/ui.js')), ...wrapped(read('js/scene.js')), ...wrapped(read('js/rules.js')), ...wrapped(read('js/items.js')),
    ...literals(read('js/quests.js')), ...literals(read('js/items.js')), ...literals(read('js/prefs.js')),
    ...literals(read('js/rules.js')), ...literals(read('js/storage.js')),
  ]);
  const missing = [...keys].filter((k) => HANGUL.test(k) && !Object.prototype.hasOwnProperty.call(EN, k));
  assert.deepEqual(missing, []);
  assert.ok(keys.size > 400, `글자를 제대로 모으지 못했다 (${keys.size})`);
});
test('영어 사전: 번역에 한글이 남아 있지 않고, 빈칸 번호가 원문과 같다', () => {
  for (const [ko, en] of Object.entries(EN)) {
    assert.ok(!HANGUL.test(en), `한글이 남음: ${ko}`);
    const slots = (s) => [...new Set((s.match(/\{(\d)/g) || []))].sort().join();
    assert.equal(slots(en), slots(ko), `빈칸이 다름: ${ko}`);
  }
});
test('화면 코드에 감싸지 않은 한글 글자가 없다', () => {
  for (const f of ['js/ui.js', 'js/scene.js']) {
    const code = read(f).split('\n').map((l) => l.replace(/\/\/.*$/, '').replace(/\b[LT]\('(?:[^'\\]|\\.)*'/g, ''));
    code.forEach((line, i) => {
      // 한국어일 때만 쓰는 날짜·조사 글자는 예외 (english()로 갈라 놓은 줄)
      if (/english\(\)|code % 28|월 \$\{|요일`|Language \/ 언어/.test(line)) return;
      assert.ok(!HANGUL.test(line), `${f}:${i + 1} ${line.trim()}`);
    });
  }
});
test('t: 언어에 따라 바꾸고, 빈칸의 글자도 사전에서 찾는다', () => {
  I18n.setLang('ko');
  assert.equal(I18n.t('{0} 처치! +{1} XP, +{2} G{3}', '귀찮음 슬라임', 30, 20, ''), '귀찮음 슬라임 처치! +30 XP, +20 G');
  assert.equal(I18n.tr('체력'), '체력');
  I18n.setLang('en');
  assert.equal(I18n.t('{0} 처치! +{1} XP, +{2} G{3}', '귀찮음 슬라임', 30, 20, ''), 'Defeated Can\'t-Be-Bothered Slime! +30 XP, +20 G');
  assert.equal(I18n.tr('체력'), 'Body');
  assert.equal(I18n.tr('내가 직접 적은 할 일'), '내가 직접 적은 할 일');
  assert.equal(I18n.t('퀘스트 {0}개', 1), '1 quest');
  assert.equal(I18n.t('퀘스트 {0}개', 3), '3 quests');
  assert.equal(I18n.setLang('xx'), false);
  assert.equal(I18n.lang(), 'en');
});
test('자료의 이름이 모두 번역된다', () => {
  I18n.setLang('en');
  const names = [
    ...QuestData.POOL.map((q) => q.title), ...QuestData.POOL.map((q) => q.small).filter(Boolean), ...QuestData.FIRST_STEPS, ...QuestData.STATS.map((s) => s.label), ...Object.values(QuestData.JOBS),
    ...QuestData.ZONES.flatMap((z) => [z.name, z.boss.name, ...z.monsters.map((m) => m.name)]),
    ...ItemData.ITEMS.map((i) => i.name),
  ];
  for (const n of names) assert.notEqual(I18n.tr(n), n, n);
});
