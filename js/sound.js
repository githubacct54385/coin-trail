// Sound and Read aloud. All sound is made by the browser as you play. There are no audio files.
// Each theme has its own tune (chords, bass, melody and drums) and its own voice for sound effects.
const Sound = (() => {
  let ctx = null, master = null, sfxBus = null, musicBus = null, echo = null, noise = null;
  let muted = false, musicOn = true, theme = null, timer = null, step = 0, nextTime = 0;
  const listeners = [];

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
        musicBus = ctx.createGain(); musicBus.gain.value = 0.2; musicBus.connect(master);
        echo = ctx.createDelay(1.0); echo.delayTime.value = 0.28;
        const fb = ctx.createGain(); fb.gain.value = 0.35;
        echo.connect(fb); fb.connect(echo); echo.connect(master);
        // One second of noise, for drums and swishes.
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; return false; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  const hz = (root, semis) => root * Math.pow(2, semis / 12);

  // One note. `to` slides the pitch, `filter` softens bright waves, `send` adds echo.
  function tone(freq, when, dur, { wave = 'triangle', gain = 0.3, to = null, bus = sfxBus, send = 0, filter = 0, attack = 0.012 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(freq, when);
    if (to) o.frequency.exponentialRampToValueAtTime(to, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    let out = g;
    o.connect(g);
    const f = filter || (wave === 'sawtooth' || wave === 'square' ? 3200 : 0);
    if (f) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f; g.connect(lp); out = lp; }
    out.connect(bus);
    if (send && echo) { const s = ctx.createGain(); s.gain.value = send; out.connect(s); s.connect(echo); }
    o.start(when); o.stop(when + dur + 0.05);
  }
  // A burst of noise, for drums, swishes and clangs.
  function hiss(when, dur, { type = 'highpass', freq = 6000, q = 1, gain = 0.2, bus = sfxBus } = {}) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(when, Math.random() * 0.5); src.stop(when + dur + 0.02);
  }
  const kick = (t, g = 0.9, bus = musicBus) => tone(130, t, 0.16, { wave: 'sine', gain: g, to: 42, bus, attack: 0.004 });
  const snare = (t, g = 0.35, bus = musicBus) => { hiss(t, 0.12, { type: 'bandpass', freq: 1800, q: 0.7, gain: g, bus }); tone(190, t, 0.08, { wave: 'triangle', gain: g * 0.6, bus, to: 120 }); };
  const hat = (t, g = 0.12, len = 0.04, bus = musicBus) => hiss(t, len, { type: 'highpass', freq: 7000, gain: g, bus });

  // ---------- sound effects ----------
  // Short sounds. Each theme gives them a different voice (wave, root note and echo).
  function sfx(name) {
    if (muted || !ensure() || !theme) return;
    const s = theme.sound, t = ctx.currentTime + 0.01, w = s.wave, r = s.root;
    const n = k => hz(r, s.scale[k % s.scale.length] + (k >= s.scale.length ? 12 : 0));
    const o = { wave: w, send: s.echo };
    switch (name) {
      case 'tick': tone(hz(r, 12), t, 0.05, { ...o, gain: 0.12 }); break;
      case 'roll': for (let i = 0; i < 9; i++) { hiss(t + i * 0.1, 0.05, { type: 'bandpass', freq: 2500 + (i % 3) * 700, q: 2, gain: 0.25 }); tone(hz(r, 12 + (i % 3) * 3), t + i * 0.1, 0.04, { wave: 'square', gain: 0.05 }); } break;
      case 'land': tone(hz(r, -12), t, 0.12, { ...o, gain: 0.22, to: hz(r, -17) }); tone(hz(r, 0), t + 0.09, 0.1, { ...o, gain: 0.12 }); break;
      case 'step': tone(hz(r, 0), t, 0.07, { ...o, gain: 0.16, to: hz(r, 5) }); break;
      case 'coin': tone(n(5), t, 0.1, { ...o, gain: 0.2 }); tone(n(7), t + 0.08, 0.18, { ...o, gain: 0.2 }); break;
      case 'pay': tone(n(4), t, 0.12, { ...o, gain: 0.2 }); tone(n(1), t + 0.1, 0.2, { ...o, gain: 0.2 }); break;
      case 'buy': [0, 2, 4, 6].forEach((k, i) => tone(n(k), t + i * 0.07, 0.16, { ...o, gain: 0.2 })); break;
      case 'card': [7, 5, 6, 7].forEach((k, i) => tone(n(k), t + i * 0.06, 0.12, { ...o, gain: 0.14 })); hiss(t, 0.1, { freq: 5000, gain: 0.12 }); break;
      case 'star': [0, 2, 4, 5, 7].forEach((k, i) => tone(n(k), t + i * 0.06, 0.2, { ...o, gain: 0.18 })); break;
      case 'bump': tone(hz(r, -12), t, 0.2, { ...o, gain: 0.25, to: hz(r, -24) }); break;
      case 'win': [0, 2, 4, 7, 4, 7, 9].forEach((k, i) => tone(n(k), t + i * 0.13, 0.3, { ...o, gain: 0.22 })); break;
      case 'click': tone(hz(r, 12), t, 0.04, { ...o, gain: 0.1 }); break;
      // When a token lands on a space:
      case 'plop': tone(hz(r, 7), t, 0.14, { ...o, gain: 0.2, to: hz(r, 0) }); tone(hz(r, 19), t + 0.07, 0.12, { ...o, gain: 0.1 }); break;      // a place: a friendly "pop-ding"
      case 'shower': for (let i = 0; i < 7; i++) tone(n(3 + (i * 2) % 5) * 1.5, t + i * 0.055, 0.12, { ...o, wave: 'triangle', gain: 0.14 }); break; // gift: coins falling
      case 'wah': [0, -2, -4, -7].forEach((k, i) => tone(hz(r, 7 + k), t + i * 0.17, 0.22, { ...o, wave: 'triangle', gain: 0.2, to: hz(r, 5 + k) })); break; // toll: sad trombone
      case 'chime': [12, 16, 19].forEach((k, i) => tone(hz(r, k), t + i * 0.09, 0.35, { ...o, wave: 'sine', gain: 0.16, send: 0.3 })); break; // rest, visit: a calm bell
      case 'fanfare': [0, 4, 7, 12, 7, 12, 16].forEach((k, i) => tone(hz(r, k), t + i * 0.09, i > 4 ? 0.3 : 0.14, { ...o, wave: 'square', gain: 0.1 })); break; // Start: a little trumpet call
      case 'siren': for (let i = 0; i < 4; i++) tone(hz(r, i % 2 ? 12 : 19), t + i * 0.18, 0.18, { wave: 'square', gain: 0.1, to: hz(r, i % 2 ? 19 : 12) }); break; // go to jail
      case 'clang': hiss(t, 0.25, { type: 'bandpass', freq: 900, q: 6, gain: 0.5 }); tone(hz(r, -5), t, 0.5, { wave: 'square', gain: 0.1, to: hz(r, -6) }); tone(hz(r, 3), t + 0.02, 0.35, { wave: 'sine', gain: 0.18 }); break; // the jail door
      case 'sparkle': for (let i = 0; i < 6; i++) tone(hz(r, 24 + (i * 5) % 12), t + i * 0.05, 0.1, { wave: 'sine', gain: 0.1, send: 0.3 }); break;
    }
  }

  // ---------- music ----------
  // Four bars of eight steps (eighth notes). Chords, bass, melody and drums, from the theme's `music`.
  function playStep(m, when, k) {
    const bar = Math.floor(k / 8) % 4, i = k % 8, chord = m.prog[bar];
    const spb = 60 / m.bpm;
    const send = theme.sound.echo;
    // Melody
    const note = m.melody[k % 32];
    if (note != null) tone(hz(m.root, note), when, spb * 0.55, { wave: m.lead, gain: m.leadGain, bus: musicBus, send, filter: m.leadFilter || 0 });
    // Bass: root, fifth or octave of the chord, two octaves down
    const b = m.bassLine[i];
    if (b >= 0) {
      const semis = [chord[0], chord[2], chord[0] + 12][b] - 24;
      tone(hz(m.root, semis), when, spb * 0.5, { wave: m.bass, gain: 0.5, bus: musicBus, filter: m.bassFilter || 0 });
    }
    // Chord stabs (oom-pah) or an arpeggio
    if (m.stab && (i === 2 || i === 6)) chord.forEach(c => tone(hz(m.root, c - 12), when, spb * 0.3, { wave: 'square', gain: 0.07, bus: musicBus }));
    if (m.arp) {
      const order = m.arp === 'bounce' ? [0, 1, 2, 1, 0, 1, 2, 1] : [0, 1, 2, 1, 2, 1, 0, 1];
      tone(hz(m.root, chord[order[i]] + 12), when, spb * 0.4, { wave: m.arp === 'bounce' ? 'square' : 'sine', gain: m.arp === 'bounce' ? 0.06 : 0.1, bus: musicBus, send, filter: 2500 });
    }
    // Drums
    switch (m.drums) {
      case 'march': if (i === 0 || i === 4) kick(when, 0.5); if (i === 2 || i === 6) snare(when, 0.15); hat(when, 0.05); break;
      case 'light': if (i % 2) hat(when, 0.05); if (i === 0) tone(hz(m.root, -12), when, 0.2, { wave: 'sine', gain: 0.3, bus: musicBus }); break;
      case 'carnival': if (i === 0 || i === 4) kick(when, 0.5); if (i === 2 || i === 6) snare(when, 0.2); if (i % 2) hat(when, 0.06); break;
      case 'drive': if (i % 2 === 0) kick(when, 0.55); if (i === 2 || i === 6) snare(when, 0.2); hat(when, i % 2 ? 0.1 : 0.04, i % 2 ? 0.06 : 0.03); break;
    }
  }
  function schedule() {
    if (!ctx || !theme || muted || !musicOn) return;
    const m = theme.sound.music, stepLen = 60 / m.bpm / 2;
    while (nextTime < ctx.currentTime + 0.35) { playStep(m, nextTime, step); nextTime += stepLen; step++; }
  }
  function startMusic() {
    stopMusic();
    if (muted || !musicOn || !theme || !ensure()) return;
    step = 0; nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 100); schedule();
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
    // For tests: how many notes and drum hits the tune makes in one loop.
    get playing() { return !!timer; },
    get muted() { return muted; },
    get musicOn() { return musicOn; },
    setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.8; if (v) stopMusic(); else if (musicOn && theme && ctx) startMusic(); changed(); },
    setMusic(v) { musicOn = v; if (v) startMusic(); else stopMusic(); changed(); },
    onChange(f) { listeners.push(f); },
    get canSpeak() { try { return 'speechSynthesis' in window; } catch (e) { return false; } },
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Sound;
