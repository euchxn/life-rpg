// 그림으로 그리는 두 장면: 한 주의 여정 지도, 그리고 퀘스트를 깰 때의 전투.
// 규칙은 건드리지 않는다. 여기는 보여 주기만 한다.
(function () {
  // Galmuri11은 11·22px, Galmuri14는 14px에서 또렷하다.
  const FONT = (px, bold) => (px === 14 ? '14px Galmuri14' : `${bold ? 'bold ' : ''}${px}px Galmuri11`) + ', "Malgun Gothic", sans-serif';
  const C = {
    sky: '#0f0e22', sky2: '#17143a', star: '#5a5490', moon: '#efe6ff',
    hill1: '#1d1946', hill2: '#272058', ground: '#2c2563', groundTop: '#5a4bb0', groundDark: '#221c4e',
    text: '#ecedf7', dim: '#9d9ac4', gold: '#f2c45a', xp: '#7ee2b8', hp: '#ff7a8a', ok: '#6ee7b7', black: '#06070e',
  };
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const L = I18n.tr;
  function text(ctx, raw, x, y, color, px, align, bold) {
    const str = L(String(raw));
    ctx.font = FONT(px || 11, bold);
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.black;
    ctx.fillText(str, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function bar(ctx, x, y, w, h, ratio, color) {
    ctx.fillStyle = C.black;
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#2a2d4a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, ratio))), h);
  }

  // 구역마다 다른 배경. deco는 언덕 뒤·앞에 그리는 장식.
  const THEMES = {
    field: { sky: C.sky, sky2: C.sky2, star: C.star, hill1: C.hill1, hill2: C.hill2, ground: C.ground, groundTop: C.groundTop, groundDark: C.groundDark, stars: 40, moon: true },
    forest: { sky: '#081619', sky2: '#0e2426', star: '#3f7a70', hill1: '#0f2f2c', hill2: '#15403a', ground: '#1a4a40', groundTop: '#3fa27f', groundDark: '#12352e', stars: 16, moon: true },
    hill: { sky: '#1d1233', sky2: '#4a2347', star: '#b98ac0', hill1: '#3a2452', hill2: '#4d2f5e', ground: '#5a3a5c', groundTop: '#e0915f', groundDark: '#44294a', stars: 12, moon: false },
    cave: { sky: '#0c0b12', sky2: '#15131f', star: '#0c0b12', hill1: '#1c1a29', hill2: '#252233', ground: '#2c2937', groundTop: '#6c6680', groundDark: '#1d1b27', stars: 0, moon: false },
    castle: { sky: '#070a24', sky2: '#101845', star: '#cfd6ff', hill1: '#141c52', hill2: '#1b2566', ground: '#222c70', groundTop: '#7c8cff', groundDark: '#182058', stars: 70, moon: true },
  };
  const DECO = {
    forest(ctx, W, H, groundY) {
      const tree = (x, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x - 3, groundY - h, 6, h);
        for (let i = 0; i < 4; i++) ctx.fillRect(x - 8 - i * 6, groundY - h - 44 + i * 16, 16 + i * 12, 16);
      };
      [[60, 70, '#0c2623'], [200, 96, '#0c2623'], [330, 60, '#0c2623'], [470, 104, '#0c2623'], [590, 76, '#0c2623']].forEach((t) => tree(...t));
      ctx.fillStyle = '#9fe0cf';
      ctx.globalAlpha = 0.07;
      ctx.fillRect(0, groundY - 58, W, 14);
      ctx.fillRect(0, groundY - 30, W, 10);
      ctx.globalAlpha = 1;
    },
    hill(ctx, W, H, groundY) {
      ctx.fillStyle = '#ffb36b';
      ctx.fillRect(W / 2 - 22, groundY - 96, 44, 30);
      ctx.fillRect(W / 2 - 30, groundY - 88, 60, 14);
      ctx.fillStyle = '#ffd9a8';
      ctx.fillRect(W / 2 - 14, groundY - 90, 28, 18);
      ctx.fillStyle = '#7a4a78';
      [[70, 44, 90], [260, 70, 60], [430, 36, 110], [540, 78, 70]].forEach(([x, y, w]) => {
        ctx.fillRect(x, y, w, 6);
        ctx.fillRect(x + 12, y - 6, w - 30, 6);
      });
    },
    cave(ctx, W, H, groundY) {
      ctx.fillStyle = '#1c1a29';
      for (let i = 0; i < 12; i++) {
        const x = (i * 57 + 13) % W;
        const len = 20 + ((i * 37) % 48);
        ctx.fillRect(x, 0, 22, len * 0.4);
        ctx.fillRect(x + 4, 0, 14, len * 0.7);
        ctx.fillRect(x + 8, 0, 6, len);
      }
      const crystal = (x, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, groundY - h, 6, h);
        ctx.fillRect(x - 6, groundY - h * 0.55, 6, h * 0.55);
        ctx.fillRect(x + 6, groundY - h * 0.7, 6, h * 0.7);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.5;
        ctx.fillRect(x + 2, groundY - h + 2, 2, h * 0.4);
        ctx.globalAlpha = 1;
      };
      crystal(250, 34, '#7c6bd6');
      crystal(390, 22, '#4fb8c9');
      crystal(30, 26, '#7c6bd6');
      crystal(600, 30, '#4fb8c9');
    },
    castle(ctx, W, H, groundY) {
      ctx.fillStyle = '#0c1238';
      const tower = (x, w, h) => {
        ctx.fillRect(x, groundY - h, w, h);
        for (let i = 0; i < w; i += 12) ctx.fillRect(x + i, groundY - h - 8, 8, 8);
      };
      tower(220, 36, 120);
      tower(256, 110, 70);
      tower(366, 44, 140);
      tower(410, 60, 54);
      ctx.fillStyle = '#ffd98a';
      [[232, 96], [232, 60], [300, 40], [330, 40], [382, 116], [382, 84], [382, 50], [436, 30]].forEach(([x, up]) => ctx.fillRect(x, groundY - up, 6, 10));
    },
  };

  function backdrop(ctx, W, H, groundY, themeName) {
    const T = THEMES[themeName] || THEMES.field;
    ctx.fillStyle = T.sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = T.sky2;
    ctx.fillRect(0, Math.round(groundY * 0.45), W, groundY);
    ctx.fillStyle = T.star;
    for (let i = 0; i < T.stars; i++) ctx.fillRect((i * 131 + 17) % W, (i * 71 + 9) % Math.round(groundY * 0.7), 2, 2);
    if (T.moon) {
      ctx.fillStyle = C.moon;
      ctx.fillRect(W - 84, 26, 24, 16);
      ctx.fillRect(W - 80, 22, 16, 24);
      ctx.fillStyle = '#d6c29a';
      ctx.fillRect(W - 76, 30, 4, 4);
      ctx.fillRect(W - 68, 38, 4, 4);
    }
    const hills = (color, base, amp, step, phase) => {
      ctx.fillStyle = color;
      for (let x = 0; x < W; x += 4) {
        const h = Math.round((Math.sin((x + phase) / step) + Math.sin((x + phase) / (step * 0.37))) * amp);
        ctx.fillRect(x, base - h, 4, groundY - base + h);
      }
    };
    hills(T.hill1, groundY - 44, 14, 70, 0);
    if (DECO[themeName]) DECO[themeName](ctx, W, H, groundY);
    hills(T.hill2, groundY - 20, 9, 46, 120);
    ctx.fillStyle = T.ground;
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = T.groundTop;
    ctx.fillRect(0, groundY, W, 4);
    ctx.fillStyle = T.groundDark;
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 97 + 31) % W, groundY + 12 + ((i * 37) % Math.max(8, H - groundY - 20)), 8, 2);
  }

  // ---------- 여정 지도 ----------
  // model: { days: [{ label, state: 'done'|'rest'|'today'|'future', count }], look, boss: null | { hp, max, defeated } }
  function drawMap(canvas, model, time) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const groundY = 150;
    ctx.imageSmoothingEnabled = false;
    backdrop(ctx, W, H, groundY);

    const n = model.days.length;
    const x0 = 52;
    const gap = 76;
    const nodeY = groundY + 26;
    const bossX = x0 + n * gap + 14;

    // 길
    ctx.fillStyle = '#6a70ad';
    for (let x = x0 - 24; x < bossX + 20; x += 12) ctx.fillRect(x, nodeY + 2, 6, 2);

    model.days.forEach((d, i) => {
      const x = x0 + i * gap;
      const today = d.state === 'today';
      ctx.fillStyle = C.black;
      ctx.fillRect(x - 15, nodeY - 3, 30, 12);
      ctx.fillStyle = today ? C.xp : d.state === 'done' ? C.gold : d.state === 'rest' ? '#565b84' : '#3b4172';
      ctx.fillRect(x - 13, nodeY - 1, 26, 8);
      text(ctx, d.label, x, nodeY + 28, today ? C.text : C.dim, 11, 'center', today);

      if (d.state === 'done') {
        for (let p = 0; p < d.count; p++) {
          ctx.fillStyle = C.black;
          ctx.fillRect(x - 15 + p * 11, nodeY - 21, 10, 10);
          ctx.fillStyle = C.gold;
          ctx.fillRect(x - 13 + p * 11, nodeY - 19, 6, 6);
        }
      } else if (d.state === 'rest') {
        Sprites.draw(ctx, 'tent', x - 16, nodeY - 26, 2, { alpha: 0.8 });
        text(ctx, L('휴식'), x, nodeY - 24, C.dim, 11);
      } else if (today) {
        const bob = reduced() ? 0 : Math.floor(time / 450) % 2;
        Sprites.drawHero(ctx, x - 24, nodeY - 47 - bob, 3, model.look);
        if (model.look.weapon) Sprites.draw(ctx, 'sword', x + 12, nodeY - 34 - bob, 2, { colors: model.look.weapon });
        text(ctx, `${d.count} / 3`, x, nodeY - 54, C.xp, 11, 'center', true);
      }
    });

    // 한 주의 끝: 주간 보스
    if (model.boss) {
      const b = model.boss;
      const bob = reduced() || b.defeated ? 0 : Math.floor(time / 600) % 2;
      Sprites.draw(ctx, 'boss', bossX - 24, nodeY - 46 + bob, 3, { alpha: b.defeated ? 0.25 : 1 });
      if (b.defeated) text(ctx, L('처치!'), bossX, nodeY - 54, C.ok, 11, 'center', true);
      else bar(ctx, bossX - 24, nodeY - 58, 48, 6, b.hp / b.max, C.hp);
      text(ctx, L('보스'), bossX, nodeY + 28, C.hp, 11, 'center', true);
    } else {
      Sprites.draw(ctx, 'sign', bossX - 16, nodeY - 30, 2, { alpha: 0.7 });
      text(ctx, L('보스 ?'), bossX, nodeY + 28, C.dim, 11);
    }
  }

  // 지도를 그리고, 캐릭터가 숨 쉬듯 움직이게 한다. canvas가 화면에서 사라지면 스스로 멈춘다.
  function mountMap(canvas, model) {
    const paint = () => drawMap(canvas, model, performance.now());
    paint();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (canvas.isConnected) paint(); });
    if (reduced()) return;
    const timer = setInterval(() => {
      if (!canvas.isConnected) clearInterval(timer);
      else if (!document.hidden) paint();
    }, 225);
  }

  // 전투가 없을 때의 한 장면: 캐릭터와 몬스터가 마주 서 있다.
  // opts: { look, sprite, colors, theme, scale }
  function drawIdle(canvas, opts) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const groundY = 210;
    const heroScale = 6;
    const mW = 16 * opts.scale;
    ctx.imageSmoothingEnabled = false;
    backdrop(ctx, W, canvas.height, groundY, opts.theme);
    const hy = groundY - 16 * heroScale + heroScale;
    Sprites.drawHero(ctx, 110, hy, heroScale, opts.look);
    if (opts.look.weapon) Sprites.draw(ctx, 'sword', 110 + 12 * heroScale, hy + 4 * heroScale, 4, { colors: opts.look.weapon });
    Sprites.draw(ctx, opts.sprite, W - 150 - mW / 2, groundY - mW + opts.scale, opts.scale, { flip: true, colors: opts.colors });
  }

  // ---------- 집중 타이머: 시간이 가는 만큼 몬스터에게 걸어간다 ----------
  // getModel()은 지금 모습을 돌려준다: { look, sprite, colors, theme, progress(0~1), walking }
  function drawWalk(canvas, model, time) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const groundY = canvas.height - 44;
    const scale = 5;
    const size = 16 * scale;
    const start = 36;
    const monsterX = W - 60 - size;
    const step = model.walking && !reduced() ? Math.floor(time / 225) % 2 : 0;
    ctx.imageSmoothingEnabled = false;
    backdrop(ctx, W, canvas.height, groundY, model.theme);
    const x = Math.round(start + (monsterX - size - 14 - start) * model.progress);
    // 지나온 길
    ctx.fillStyle = C.gold;
    for (let px = start; px < x; px += 14) ctx.fillRect(px, groundY + 20, 6, 4);
    const y = groundY - size + scale - step * 4;
    Sprites.drawHero(ctx, x, y, scale, model.look);
    if (model.look.weapon) Sprites.draw(ctx, 'sword', x + 12 * scale, y + 4 * scale, 3, { colors: model.look.weapon });
    Sprites.draw(ctx, model.sprite, monsterX, groundY - size + scale, scale, { flip: true, colors: model.colors });
  }
  function mountWalk(canvas, getModel) {
    const paint = () => { const m = getModel(); if (m) drawWalk(canvas, m, performance.now()); };
    paint();
    const timer = setInterval(() => {
      if (!canvas.isConnected) clearInterval(timer);
      else if (!document.hidden) paint();
    }, 225);
  }

  // ---------- 전투 ----------
  // opts: { look, sprite, colors, theme, name, scale, damage, lines: [{ text, color }], dies }
  // 끝나거나 건너뛰면 onDone을 한 번 부른다.
  function playBattle(canvas, opts, onDone) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const groundY = 210;
    ctx.imageSmoothingEnabled = false;
    const heroScale = 6;
    const heroHome = 110;
    const mScale = opts.scale;
    const mW = 16 * mScale;
    const mX = W - 150 - mW / 2;
    const mY = groundY - mW + mScale * 1;
    const heroReach = mX - 16 * heroScale + 20;
    const T = { dash: 220, hit: 220, back: 520, fade: 950, end: opts.dies ? 1900 : 1300 };
    const start = performance.now();
    let finished = false;
    let hitPlayed = false;
    let fadePlayed = false;
    let raf = 0;

    function frame(now) {
      const t = now - start;
      backdrop(ctx, W, H, groundY, opts.theme);

      // 캐릭터: 달려가서 베고 돌아온다
      let hx = heroHome;
      if (t < T.dash) hx = heroHome + (heroReach - heroHome) * (t / T.dash);
      else if (t < T.back) hx = heroReach - (heroReach - heroHome) * ((t - T.dash) / (T.back - T.dash));
      const hy = groundY - 16 * heroScale + heroScale;
      Sprites.drawHero(ctx, hx, hy, heroScale, opts.look);
      if (opts.look.weapon) Sprites.draw(ctx, 'sword', hx + 12 * heroScale, hy + 4 * heroScale - (t > T.dash - 60 && t < T.hit + 90 ? 18 : 0), 4, { colors: opts.look.weapon });

      // 몬스터: 맞으면 하얗게 번쩍이고 흔들린다
      const sinceHit = t - T.hit;
      const flashing = sinceHit >= 0 && sinceHit < 90;
      const shake = sinceHit >= 0 && sinceHit < 260 ? Math.round(Math.sin(sinceHit / 18) * 6) : 0;
      let alpha = 1;
      if (opts.dies && t > T.back) alpha = Math.max(0, 1 - (t - T.back) / (T.fade - T.back));
      if (alpha > 0) Sprites.draw(ctx, opts.sprite, mX + shake, mY, mScale, { flash: flashing, alpha, flip: true, colors: opts.colors });
      text(ctx, opts.name, mX + mW / 2, mY - 14, alpha > 0.4 ? C.text : C.dim, 14, 'center', true);

      if (sinceHit >= 0) {
        if (!hitPlayed) { hitPlayed = true; Sfx.play('hit'); }
        // 베는 자국
        if (sinceHit < 140) {
          ctx.fillStyle = '#ffffff';
          for (let i = 0; i < 9; i++) ctx.fillRect(mX + mW * 0.15 + i * (mW * 0.08), mY + mW * 0.2 + i * (mW * 0.07), 10, 4);
        }
        // 피해 숫자가 떠오른다
        if (sinceHit < 700) text(ctx, opts.damage, mX - 18, mY + mW * 0.45 - sinceHit * 0.05, C.hp, 22, 'right', true);
      }

      // 쓰러지면 조각이 흩어진다
      if (opts.dies && t > T.back && t < T.fade + 250) {
        if (!fadePlayed) { fadePlayed = true; Sfx.play('defeat'); }
        const p = (t - T.back) / (T.fade + 250 - T.back);
        ctx.fillStyle = C.gold;
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          ctx.fillRect(mX + mW / 2 + Math.cos(ang) * p * 80, mY + mW / 2 + Math.sin(ang) * p * 60 - p * 20, 6, 6);
        }
      }

      // 보상
      if (t > T.back + 120) {
        opts.lines.forEach((line, i) => {
          const appear = T.back + 120 + i * 140;
          if (t > appear) text(ctx, line.text, W / 2, 70 + i * 30 - Math.min(10, (t - appear) * 0.05), line.color, 22, 'center', true);
        });
      }

      if (t >= T.end) finish();
      else raf = requestAnimationFrame(frame);
    }

    function finish() {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      onDone();
    }

    if (reduced() || (globalThis.Prefs && Prefs.get().skipBattle)) {
      // 움직임 줄이기 또는 "전투 장면 건너뛰기": 결과 한 장면만 잠깐 보여 준다
      backdrop(ctx, W, H, groundY, opts.theme);
      Sprites.drawHero(ctx, heroHome, groundY - 16 * heroScale + heroScale, heroScale, opts.look);
      Sprites.draw(ctx, opts.sprite, mX, mY, mScale, { alpha: opts.dies ? 0.25 : 1, flip: true, colors: opts.colors });
      text(ctx, opts.name, mX + mW / 2, mY - 14, C.text, 14, 'center', true);
      opts.lines.forEach((line, i) => text(ctx, line.text, W / 2, 70 + i * 30, line.color, 22, 'center', true));
      Sfx.play('hit');
      setTimeout(finish, reduced() ? 900 : 450);
    } else {
      raf = requestAnimationFrame(frame);
    }
    return finish;
  }

  globalThis.Scene = { C, mountMap, drawMap, mountWalk, drawIdle, playBattle };
})();
