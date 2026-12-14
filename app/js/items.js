// 장비 목록 (데이터만). xp·gold는 보너스 퍼센트, colors는 그림의 색을 바꾼다.
// 무기는 검 그림의 w/W(날)·y(손잡이), 갑옷은 캐릭터의 a/A(옷)·t(장식), 장신구는 y/Y/D를 바꾼다.
(function () {
  const T = (typeof module !== 'undefined' ? require('./i18n.js') : globalThis.I18n).t;
  const ITEMS = [
    { id: 'w1', slot: 'weapon', rarity: 'common', name: '나무 검', xp: 2, gold: 0, colors: { w: '#c9a36a', W: '#8a6a4a', y: '#6b4f36' } },
    { id: 'w2', slot: 'weapon', rarity: 'common', name: '강철 검', xp: 4, gold: 0, colors: { w: '#ffffff', W: '#cfd6e6', y: '#f5c542' } },
    { id: 'w3', slot: 'weapon', rarity: 'rare', name: '불꽃 검', xp: 8, gold: 0, colors: { w: '#ffd27a', W: '#ff8a5c', y: '#c0304a' } },
    { id: 'w4', slot: 'weapon', rarity: 'rare', name: '서리 검', xp: 6, gold: 3, colors: { w: '#e6fbff', W: '#38d6ff', y: '#3557c4' } },
    { id: 'w5', slot: 'weapon', rarity: 'epic', name: '별빛 검', xp: 15, gold: 0, colors: { w: '#fff0a8', W: '#b07cff', y: '#7c5cff' } },

    { id: 'a1', slot: 'armor', rarity: 'common', name: '가죽 갑옷', xp: 0, gold: 2, colors: { a: '#a8743f', A: '#7a5230', t: '#e2c08a' } },
    { id: 'a2', slot: 'armor', rarity: 'common', name: '사슬 갑옷', xp: 0, gold: 4, colors: { a: '#9aa3b8', A: '#6c7590', t: '#e6e8ff' } },
    { id: 'a3', slot: 'armor', rarity: 'rare', name: '숲의 망토', xp: 0, gold: 8, colors: { a: '#2fa866', A: '#1f7a48', t: '#f5c542' } },
    { id: 'a4', slot: 'armor', rarity: 'rare', name: '심홍 갑옷', xp: 3, gold: 6, colors: { a: '#c0304a', A: '#8c1f38', t: '#f5c542' } },
    { id: 'a5', slot: 'armor', rarity: 'epic', name: '황금 갑옷', xp: 0, gold: 15, colors: { a: '#f5c542', A: '#c9932a', t: '#ffffff' } },

    { id: 'c1', slot: 'charm', rarity: 'common', name: '네잎클로버', xp: 0, gold: 3, colors: { y: '#4ade80', Y: '#a7f3c1', D: '#22a35a' } },
    { id: 'c2', slot: 'charm', rarity: 'rare', name: '집중의 반지', xp: 6, gold: 0, colors: { y: '#38d6ff', Y: '#e6fbff', D: '#1f9fc4' } },
    { id: 'c3', slot: 'charm', rarity: 'epic', name: '불씨 목걸이', xp: 8, gold: 8, colors: { y: '#ff8a5c', Y: '#ffd27a', D: '#c0304a' } },
  ];
  const SLOTS = [
    { id: 'weapon', label: '무기', icon: 'sword' },
    { id: 'armor', label: '갑옷', icon: 'armor' },
    { id: 'charm', label: '장신구', icon: 'charm' },
  ];
  const RARITY = {
    common: { label: '일반', color: '#a4a7c9' },
    rare: { label: '희귀', color: '#38d6ff' },
    epic: { label: '영웅', color: '#f5c542' },
  };
  const BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  const byId = (id) => BY_ID[id] || null;
  // 무기는 전투에서 주는 피해도 올린다.
  const attackOf = (item) => (item && item.slot === 'weapon' ? (item.xp + item.gold) * 2 : 0);
  const bonusText = (item) =>
    [attackOf(item) ? T('피해 +{0}', attackOf(item)) : '', item.xp ? `EXP +${item.xp}%` : '', item.gold ? T('골드 +{0}%', item.gold) : ''].filter(Boolean).join(' · ');

  const api = { ITEMS, SLOTS, RARITY, byId, bonusText, attackOf };
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.ItemData = api;
})();
