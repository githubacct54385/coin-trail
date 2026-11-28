// Sound and Read aloud. All sound is made by the browser as you play. There are no audio files.
const Sound = (() => {
  let ctx = null, master = null, sfxBus = null, musicBus = null, echo = null;
  let muted = false, musicOn = true, theme = null, timer = null, beat = 0, nextTime = 0;
  const listeners = [];

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(master);
        musicBus = ctx.createGain(); musicBus.gain.value = 0.16; musicBus.connect(master);
        echo = ctx.createDelay(1.0); echo.delayTime.value = 0.28;
        const fb = ctx.createGain(); fb.gain.value = 0.35;
        echo.connect(fb); fb.connect(echo); echo.connect(master);
      } catch (e) { ctx = null; return false; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  const hz = (root, semis) => root * Math.pow(2, semis / 12);

  function tone(freq, when, dur, { wave = 'triangle', gain = 0.3, to = null, bus = sfxBus, send = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(freq, when);
    if (to) o.frequency.exponentialRampToValueAtTime(to, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(bus);
    if (send && echo) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(echo); }
    o.start(when); o.stop(when + dur + 0.05);
  }

  // Short sounds. Each theme gives them a different voice (wave, root note and echo).
  function sfx(name) {
    if (muted || !ensure() || !theme) return;
    const s = theme.sound, t = ctx.currentTime + 0.01, w = s.wave, r = s.root;
    const n = k => hz(r, s.scale[k % s.scale.length] + (k >= s.scale.length ? 12 : 0));
    const o = { wave: w, send: s.echo };
    switch (name) {
      case 'tick': tone(hz(r, 12), t, 0.05, { ...o, gain: 0.12 }); break;
      case 'roll': for (let i = 0; i < 9; i++) tone(hz(r, 12 + (i % 3) * 3), t + i * 0.1 + (i % 2) * 0.02, 0.05, { ...o, wave: 'square', gain: 0.07 }); break;
      case 'land': tone(hz(r, -12), t, 0.12, { ...o, gain: 0.22, to: hz(r, -17) }); tone(hz(r, 0), t + 0.09, 0.1, { ...o, gain: 0.12 }); break;
      case 'step': tone(hz(r, 0), t, 0.07, { ...o, gain: 0.16, to: hz(r, 5) }); break;
      case 'coin': tone(n(5), t, 0.1, { ...o, gain: 0.2 }); tone(n(7), t + 0.08, 0.18, { ...o, gain: 0.2 }); break;
      case 'pay': tone(n(4), t, 0.12, { ...o, gain: 0.2 }); tone(n(1), t + 0.1, 0.2, { ...o, gain: 0.2 }); break;
      case 'buy': [0, 2, 4, 6].forEach((k, i) => tone(n(k), t + i * 0.07, 0.16, { ...o, gain: 0.2 })); break;
      case 'card': [7, 5, 6, 7].forEach((k, i) => tone(n(k), t + i * 0.06, 0.12, { ...o, gain: 0.14 })); break;
      case 'star': [0, 2, 4, 5, 7].forEach((k, i) => tone(n(k), t + i * 0.06, 0.2, { ...o, gain: 0.18 })); break;
      case 'bump': tone(hz(r, -12), t, 0.2, { ...o, gain: 0.25, to: hz(r, -24) }); break;
      case 'win': [0, 2, 4, 7, 4, 7, 9].forEach((k, i) => tone(n(k), t + i * 0.13, 0.3, { ...o, gain: 0.22 })); break;
      case 'click': tone(hz(r, 12), t, 0.04, { ...o, gain: 0.1 }); break;
    }
  }

  // Music: a little tune from the theme, looped softly.
  function schedule() {
    if (!ctx || !theme || muted || !musicOn) return;
    const s = theme.sound, spb = 60 / s.bpm;
    while (nextTime < ctx.currentTime + 0.3) {
      const k = s.motif[beat % s.motif.length];
      const note = s.scale[k % s.scale.length] || 0;
      tone(hz(s.root, note), nextTime, spb * 0.9, { wave: s.wave, gain: 0.5, bus: musicBus, send: s.echo });
      if (beat % 4 === 0) tone(hz(s.root, s.scale[0] - 12), nextTime, spb * 1.8, { wave: 'sine', gain: 0.6, bus: musicBus });
      nextTime += spb; beat++;
    }
  }
  function startMusic() {
    stopMusic();
    if (muted || !musicOn || !theme || !ensure()) return;
    beat = 0; nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 120); schedule();
  }
  function stopMusic() { if (timer) clearInterval(timer); timer = null; }

  const changed = () => listeners.forEach(f => f());

  // Read aloud uses the voice that is built into the browser.
  let voice = null;
  function pickVoice() {
    try {
      const all = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
      voice = all.find(v => v.localService) || all[0] || null;
    } catch (e) { voice = null; }
  }
  const speaking = () => { try { return speechSynthesis.speaking; } catch (e) { return false; } };
  function speak(text) {
    try {
      if (!('speechSynthesis' in window)) return false;
      speechSynthesis.cancel();
      if (!text) return false;
      if (!voice) pickVoice();
      const u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.lang = (voice && voice.lang) || 'en-US';
      u.rate = 0.9;
      speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  const stopSpeaking = () => { try { speechSynthesis.cancel(); } catch (e) {} };
  try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) {}

  return {
    setTheme(t) { theme = t; if (timer) startMusic(); },
    sfx, speak, stopSpeaking, speaking,
    startMusic, stopMusic,
    unlock: ensure,
    get muted() { return muted; },
    get musicOn() { return musicOn; },
    setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.8; if (v) stopMusic(); else if (musicOn && theme && ctx) startMusic(); changed(); },
    setMusic(v) { musicOn = v; if (v) startMusic(); else stopMusic(); changed(); },
    onChange(f) { listeners.push(f); },
    get canSpeak() { try { return 'speechSynthesis' in window; } catch (e) { return false; } },
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Sound;
