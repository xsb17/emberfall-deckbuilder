// Tiny WebAudio synth: no audio files, just oscillator blips. Created lazily
// on the first user gesture (browsers block audio before interaction).
let ctx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureCtx() {
  if (ctx) {
    // Browsers suspend the context until a gesture (and on tab switch);
    // resume on every use so sounds never silently die.
    if (ctx.state === 'suspended' && ctx.resume) {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* decoration */ }
    }
    return ctx;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

function blip(freq, dur, type, gain, when = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ac.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(ac.currentTime + when);
    osc.stop(ac.currentTime + when + dur);
  } catch {
    // Audio is decoration; never let it break the game.
  }
}

/** Play one of the game's named sounds. */
export function playSound(name) {
  switch (name) {
    case 'play': blip(520, 0.09, 'triangle', 0.12); break;
    case 'hit': blip(180, 0.12, 'sawtooth', 0.14); blip(120, 0.14, 'square', 0.08, 0.02); break;
    case 'detonate': blip(70, 0.42, 'sawtooth', 0.22); blip(46, 0.5, 'square', 0.18, 0.02); blip(880, 0.16, 'triangle', 0.1, 0.01); break;
    case 'overload': blip(52, 0.65, 'sawtooth', 0.3); blip(36, 0.8, 'square', 0.26, 0.02); blip(64, 0.55, 'triangle', 0.24, 0.01); blip(1560, 0.07, 'square', 0.09); blip(2210, 0.09, 'sawtooth', 0.07, 0.04); blip(1170, 0.12, 'square', 0.06, 0.1); break;
    case 'hurt': blip(140, 0.16, 'square', 0.14); blip(98, 0.2, 'sawtooth', 0.1, 0.03); break;
    case 'summon': blip(392, 0.14, 'sine', 0.1); blip(587, 0.18, 'sine', 0.1, 0.09); break;
    case 'block': blip(300, 0.08, 'sine', 0.1); break;
    case 'draw': blip(660, 0.06, 'sine', 0.06); break;
    case 'win': blip(523, 0.12, 'triangle', 0.14); blip(659, 0.12, 'triangle', 0.14, 0.1); blip(784, 0.2, 'triangle', 0.14, 0.2); break;
    case 'lose': blip(220, 0.3, 'sawtooth', 0.12); blip(165, 0.4, 'sawtooth', 0.1, 0.15); break;
    case 'vaporize': blip(1200, 0.3, 'sine', 0.13); blip(1800, 0.36, 'sine', 0.09, 0.05); blip(240, 0.24, 'triangle', 0.16); blip(96, 0.3, 'sawtooth', 0.12, 0.01); break;
    case 'zap': blip(1560, 0.08, 'square', 0.13); blip(1040, 0.1, 'square', 0.12, 0.05); blip(2080, 0.12, 'sawtooth', 0.09, 0.11); blip(784, 0.14, 'square', 0.08, 0.16); break;
    case 'swirl': blip(392, 0.24, 'sine', 0.13); blip(587, 0.24, 'sine', 0.13, 0.08); blip(880, 0.28, 'sine', 0.12, 0.16); break;
    case 'crystal': blip(1318, 0.16, 'triangle', 0.14); blip(1760, 0.22, 'triangle', 0.13, 0.07); blip(2349, 0.18, 'sine', 0.08, 0.13); break;
    case 'crit': blip(220, 0.18, 'sawtooth', 0.2); blip(1320, 0.12, 'square', 0.12, 0.01); break;
    case 'chain3': blip(659, 0.14, 'triangle', 0.16); blip(880, 0.16, 'triangle', 0.16, 0.07); break;
    case 'chain5': blip(784, 0.14, 'triangle', 0.18); blip(1047, 0.18, 'triangle', 0.18, 0.07); blip(1319, 0.2, 'triangle', 0.16, 0.14); break;
    case 'chain10': blip(1047, 0.16, 'triangle', 0.2); blip(1319, 0.18, 'triangle', 0.2, 0.07); blip(1568, 0.22, 'triangle', 0.2, 0.14); blip(2093, 0.3, 'sine', 0.18, 0.21); break;
    case 'click': blip(440, 0.05, 'sine', 0.07); break;
    case 'reward': blip(587, 0.1, 'triangle', 0.12); blip(880, 0.16, 'triangle', 0.12, 0.09); break;
    default: break;
  }
}
