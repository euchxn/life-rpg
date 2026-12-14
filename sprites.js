// 픽셀 그림. 한 글자가 한 칸이고, 글자는 아래 PALETTE의 색을 가리킨다 ('.'은 빈칸).
// 그림을 바꾸려면 이 파일만 고치면 된다.
(function () {
  const PALETTE = {
    k: '#14162a', // 외곽선
    w: '#ffffff',
    h: '#6b3f24', // 머리카락
    s: '#f2c9a0', // 피부
    S: '#d9a77c',
    e: '#14162a', // 눈
    a: '#8a6a4a', // 옷 (레벨에 따라 바뀜)
    A: '#6b4f36',
    t: '#c9a36a', // 장식 (레벨에 따라 바뀜)
    b: '#4a3324', // 신발
    g: '#4ade80', // 슬라임
    G: '#a7f3c1',
    d: '#22a35a',
    l: '#a9addb', // 유령 그늘
    W: '#e6e8ff',
    v: '#9b6bff', // 박쥐
    V: '#c9b0ff',
    o: '#b9b4a6', // 먼지
    O: '#e2dfd4',
    q: '#8a8577',
    r: '#ff5d6c', // 버섯 갓
    R: '#c93a52',
    c: '#f4e6c8', // 버섯 대
    C: '#d6c29a',
    m: '#c0304a', // 보스
    M: '#8c1f38',
    y: '#f5c542', // 금
    Y: '#fff0a8',
    D: '#c9932a',
    n: '#3b4172', // 표지판
    N: '#565b84',
  };

  const GRIDS = {
    hero: [
      '................',
      '.....kkkkkk.....',
      '....khhhhhhk....',
      '...khhhhhhhhk...',
      '...khhsssshhk...',
      '...khsesssesk...',
      '...kssssssssk...',
      '....kssSSssk....',
      '..kkkaaaaaakkk..',
      '..ksaaaaaaaask..',
      '..ksaattttaask..',
      '..kkaaAAAAaakk..',
      '...kkAAkkAAkk...',
      '....kbbkkbbk....',
      '....kkkkkkkk....',
      '................',
    ],
    slime: [
      '................',
      '................',
      '................',
      '................',
      '.....kkkkkk.....',
      '...kkggggggkk...',
      '..kgGGgggggggk..',
      '.kgGGggggggggdk.',
      '.kgggggggggggdk.',
      'kggwkggggwkgggdk',
      'kggkkggggkkgggdk',
      'kggggggggggggddk',
      'kgggggkkgggggddk',
      '.kgggggggggdddk.',
      '..kkddddddddkk..',
      '....kkkkkkkk....',
    ],
    ghost: [
      '................',
      '.....kkkkkk.....',
      '...kkWWWWWWkk...',
      '..kWWwwWWWWWWk..',
      '.kWWwwWWWWWWWlk.',
      '.kWWkkWWWkkWWlk.',
      '.kWWkkWWWkkWWlk.',
      '.kWWWWWWWWWWWlk.',
      '.kWWWWkkkWWWWlk.',
      '.kWWWWkkkWWWWlk.',
      '.kWWWWWWWWWWllk.',
      '.kWWWWWWWWWWllk.',
      '.kWWWWWWWWWlllk.',
      '.kWWkWWWkWWWklk.',
      '..kk.kkk.kkk.k..',
      '................',
    ],
    bat: [
      '................',
      '................',
      '.kk..........kk.',
      'kvvk........kvvk',
      'kvvvk.kkkk.kvvvk',
      'kvvvvkvvvvkvvvvk',
      'kvVvvvvvvvvvvVvk',
      '.kvvvvwkvwkvvvk.',
      '.kvvvvkkvkkvvvk.',
      '..kvvvvvvvvvvk..',
      '..kvkvvwvwvkvk..',
      '...k.kvvvvk.k...',
      '......kkkk......',
      '................',
      '................',
      '................',
    ],
    dust: [
      '................',
      '................',
      '...k..kk...k....',
      '..kokkookkkok...',
      '..kooooooooook..',
      '.koooOOooooooqk.',
      '.kooOOoooooooqk.',
      'kooowkoooowkoqqk',
      'koookkooookkoqqk',
      '.kooooooooooqqk.',
      '.koooookkoooqqk.',
      '..koooooooqqqk..',
      '..kqkoqqqqkqqk..',
      '...k.kkkkk.kk...',
      '................',
      '................',
    ],
    shroom: [
      '................',
      '.....kkkkkk.....',
      '...kkrrrrrrkk...',
      '..krrwwrrrrrrk..',
      '.krrrwwrrrwwrrk.',
      '.krrrrrrrrwwrRk.',
      'krrwwrrrrrrrrRRk',
      'krrwwrrrrrrrRRRk',
      '.kkkkkkkkkkkkkk.',
      '...kccccccccck..',
      '...kcwkccwkcCk..',
      '...kckkcckkcCk..',
      '...kccckkcccCk..',
      '...kccccccCCCk..',
      '....kkkkkkkkk...',
      '................',
    ],
    boss: [
      '.kk..........kk.',
      'kyyk........kyyk',
      'kyyykkkkkkkkyyyk',
      '.kykmmmmmmmmkyk.',
      '..kmmmmmmmmmmk..',
      '.kmmwwkmmkwwmmk.',
      '.kmmwkkmmkkwmmk.',
      '.kmmmmmmmmmmmMk.',
      '.kmmkwkwwkwkmMk.',
      '.kmmkkkkkkkkmMk.',
      '..kmmmmmmmmmMk..',
      '.kkmmmmmmmmMMkk.',
      'kmmkmmmmmmMMkmMk',
      'kmk.kmmkkmMk.kMk',
      '.k..kmmk.kMk..k.',
      '....kkkk.kkk....',
    ],
    tent: [
      '................',
      '................',
      '................',
      '.......kk.......',
      '......kyyk......',
      '.....kyyDyk.....',
      '....kyyyDyyk....',
      '...kyyykkDyyk...',
      '..kyyykkkkDyyk..',
      '.kyyykkkkkkDyyk.',
      'kyyykkkkkkkkDyyk',
      'kkkkkkkkkkkkkkkk',
      '................',
      '................',
      '................',
      '................',
    ],
    sign: [
      '................',
      '................',
      '..kkkkkkkkkkkk..',
      '..knnnnnnnnnnk..',
      '..knNNwwwNNNnk..',
      '..knNNNNwNNNnk..',
      '..knNNNwNNNNnk..',
      '..knNNNNNNNNnk..',
      '..knNNNwNNNNnk..',
      '..knnnnnnnnnnk..',
      '..kkkkkkkkkkkk..',
      '......kNNk......',
      '......kNNk......',
      '......kNNk......',
      '.....kkkkkk.....',
      '................',
    ],
    sword: [
      '.......kk.',
      '......kwwk',
      '.....kwWk.',
      '....kwWk..',
      '.k.kwWk...',
      'kykwWk....',
      '.kyyk.....',
      '.kbyk.....',
      'kbk.kk....',
      'kk........',
    ],
    skull: [
      '..kkkkkk..',
      '.kWWWWWWk.',
      'kWWWWWWWWk',
      'kWkkWWkkWk',
      'kWkkWWkkWk',
      'kWWWkkWWWk',
      '.kWWWWWWk.',
      '.kWkWWkWk.',
      '.kWkWWkWk.',
      '..kkkkkk..',
    ],
    coin: [
      '...kkkk...',
      '.kkyyyykk.',
      '.kyYYyyyk.',
      'kyYyyyyyDk',
      'kyYyykyyDk',
      'kyyyykyyDk',
      'kyyyyyyDDk',
      '.kyyyyDDk.',
      '.kkDDDDkk.',
      '...kkkk...',
    ],
    scroll: [
      '.kkkkkkkk.',
      'kcccccccck',
      '.kcccccck.',
      '.kckkkkck.',
      '.kcccccck.',
      '.kckkkcck.',
      '.kcccccck.',
      '.kckkkkck.',
      'kcccccccck',
      '.kkkkkkkk.',
    ],
    'hat-body': [
      '.......rr.......',
      '.....kkrrkk.....',
      '....kOooooqk....',
      '...kOooooooqk...',
      '...ko......qk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    'hat-mind': [
      '.......kk.......',
      '......kvvk......',
      '.....kvVvvk.....',
      '..kvvvvvvvvvvk..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    'hat-skill': [
      '................',
      '.....kkkkkk.....',
      '....kyyyyyyk....',
      '...kyYyyyyyDk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    'hat-life': [
      '................',
      '.....kkkkkk.....',
      '....kgGggggk....',
      '...kgGgggggdk...',
      '...kg......dk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    'hat-social': [
      '..........kk....',
      '.....kkkkkwwk...',
      '....krrrrrrwk...',
      '...krrRrrrrrk...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    'armor': [
      '.kk....kk.',
      'kaakkkkaak',
      'kaaaaaaaak',
      '.kaattaak.',
      '.kaattaak.',
      '.kaaaaaak.',
      '.kAAAAAAk.',
      '.kAAAAAAk.',
      '..kkkkkk..',
      '..........',
    ],
    'charm': [
      '...kkkk...',
      '..k....k..',
      '..k....k..',
      '...k..k...',
      '...kyyk...',
      '..kyYyyk..',
      '..kyyyDk..',
      '..kyyDDk..',
      '...kkkk...',
      '..........',
    ],
    flame: [
      '....kk....',
      '...krrk...',
      '...kryk.k.',
      '.k.kyyrkrk',
      'krkryyyrrk',
      'kryyYYyyrk',
      'kryYYYYyrk',
      'kryYwwYyrk',
      '.kryYYyrk.',
      '..kkkkkk..',
    ],
  };

  // 레벨에 따라 바뀌는 기본 옷 색과 등급 (등급 말은 직업 앞에 붙는다: "정예 전사")
  const HERO_TIERS = [
    { minLevel: 1, rank: '견습 ', colors: { a: '#8a6a4a', A: '#6b4f36', t: '#c9a36a' } },
    { minLevel: 3, rank: '', colors: { a: '#4f7cff', A: '#3557c4', t: '#f5c542' } },
    { minLevel: 6, rank: '정예 ', colors: { a: '#cfd6e6', A: '#8d96b0', t: '#38d6ff' } },
    { minLevel: 10, rank: '전설의 ', colors: { a: '#f5c542', A: '#c9932a', t: '#ff5d6c' } },
  ];
  function heroTier(level) {
    let tier = HERO_TIERS[0];
    for (const t of HERO_TIERS) if (level >= t.minLevel) tier = t;
    return tier;
  }

  // opts: { alpha, flash(전체를 흰색으로), colors(글자별 색 바꾸기), flip(좌우 뒤집기) }
  function draw(ctx, name, x, y, scale, opts) {
    const grid = GRIDS[name];
    const o = opts || {};
    const w = grid[0].length;
    const prev = ctx.globalAlpha;
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    for (let j = 0; j < grid.length; j++) {
      const row = grid[j];
      for (let i = 0; i < w; i++) {
        const ch = row[i];
        if (ch === '.') continue;
        ctx.fillStyle = o.flash ? '#ffffff' : (o.colors && o.colors[ch]) || PALETTE[ch];
        const col = o.flip ? w - 1 - i : i;
        ctx.fillRect(Math.round(x + col * scale), Math.round(y + j * scale), scale, scale);
      }
    }
    ctx.globalAlpha = prev;
  }

  // 캐릭터를 지금 모습대로 그린다. look: { colors(옷), hat(모자 그림 이름), weapon(검 색) }
  function drawHero(ctx, x, y, scale, look, opts) {
    const l = look || {};
    draw(ctx, 'hero', x, y, scale, { ...(opts || {}), colors: l.colors });
    if (l.hat) draw(ctx, l.hat, x, y, scale, opts);
  }
  function heroEl(scale, look) {
    const canvas = document.createElement('canvas');
    canvas.width = 16 * scale;
    canvas.height = 16 * scale;
    canvas.className = 'px';
    canvas.setAttribute('aria-hidden', 'true');
    drawHero(canvas.getContext('2d'), 0, 0, scale, look);
    return canvas;
  }

  // 화면에 그대로 넣을 수 있는 작은 그림 (아이콘, 초상화)
  function el(name, scale, opts) {
    const grid = GRIDS[name];
    const canvas = document.createElement('canvas');
    canvas.width = grid[0].length * scale;
    canvas.height = grid.length * scale;
    canvas.className = 'px';
    canvas.setAttribute('aria-hidden', 'true');
    draw(canvas.getContext('2d'), name, 0, 0, scale, opts);
    return canvas;
  }

  const api = { PALETTE, GRIDS, HERO_TIERS, heroTier, draw, drawHero, heroEl, el };
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.Sprites = api;
})();
