// 효과음. 파일 없이 브라우저의 소리 합성 기능으로 8비트풍 소리를 만든다.
(function () {
  const PREF_KEY = 'life-rpg-sound';
  let ctx = null;
  let enabled = true;
  try {
    enabled = window.localStorage.getItem(PREF_KEY) !== 'off';
  } catch (e) {
    enabled = true;
  }

  // 소리 크기 (0~100, 60이 기본 크기)
  const level = () => (globalThis.Prefs ? Prefs.get().volume / 60 : 1);

  function audio() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  // notes: [주파수(Hz), 시작(초), 길이(초)] 목록
  function tones(notes, type, volume) {
    if (!enabled) return;
    const ac = audio();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t0 = ac.currentTime;
    for (const [freq, start, dur] of notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t0 + start);
      gain.gain.setValueAtTime(0, t0 + start);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, (volume || 0.06) * level()), t0 + start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0 + start);
      osc.stop(t0 + start + dur + 0.02);
    }
  }

  function noise(dur, volume) {
    if (!enabled) return;
    const ac = audio();
    if (!ac) return;
    const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ac.createBufferSource();
    const gain = ac.createGain();
    gain.gain.value = (volume || 0.08) * level();
    src.buffer = buffer;
    src.connect(gain).connect(ac.destination);
    src.start();
  }

  const SOUNDS = {
    tap: () => tones([[660, 0, 0.05]], 'square', 0.03),
    hit: () => { noise(0.12, 0.1); tones([[220, 0, 0.08], [110, 0.04, 0.12]], 'square', 0.07); },
    defeat: () => tones([[523, 0, 0.07], [392, 0.07, 0.07], [262, 0.14, 0.16]], 'square', 0.05),
    coin: () => tones([[988, 0, 0.06], [1319, 0.06, 0.18]], 'square', 0.05),
    levelup: () => tones([[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.3]], 'square', 0.06),
    victory: () => tones([[392, 0, 0.12], [523, 0.12, 0.12], [659, 0.24, 0.12], [784, 0.36, 0.12], [1047, 0.5, 0.4]], 'square', 0.06),
    undo: () => tones([[330, 0, 0.06], [247, 0.06, 0.1]], 'triangle', 0.05),
    buy: () => tones([[784, 0, 0.06], [988, 0.06, 0.06], [1175, 0.12, 0.16]], 'triangle', 0.06),
  };

  const api = {
    play(name) {
      try {
        if (SOUNDS[name]) SOUNDS[name]();
      } catch (e) {
        /* 소리가 안 나도 앱은 계속 동작한다 */
      }
    },
    isEnabled: () => enabled,
    setEnabled(on) {
      enabled = !!on;
      try {
        window.localStorage.setItem(PREF_KEY, enabled ? 'on' : 'off');
      } catch (e) {
        /* 저장이 막혀 있으면 이번 실행에만 적용 */
      }
    },
  };
  globalThis.Sfx = api;
})();
