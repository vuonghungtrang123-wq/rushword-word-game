// RUSHWORD sounds: tiny WebAudio blips, generated in code — no sound files,
// no network. A mute toggle on the play screen silences them.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function blip(freq, at, dur, type = 'sine', gain = 0.12) {
  if (muted) return;
  try {
    const c = ac();
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, c.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + at + dur);
    osc.connect(g).connect(c.destination);
    osc.start(c.currentTime + at);
    osc.stop(c.currentTime + at + dur + 0.02);
  } catch {
    // Audio is decoration; a game that cannot beep still plays.
  }
}

export function playValid() {
  blip(660, 0, 0.09);
  blip(880, 0.07, 0.12);
}

export function playInvalid() {
  blip(160, 0, 0.16, 'square', 0.07);
}

export function playKeyWord() {
  [523, 659, 784, 1047].forEach((f, i) => blip(f, i * 0.09, 0.16, 'triangle', 0.14));
}

export function playTick() {
  blip(1200, 0, 0.04, 'sine', 0.05);
}

export function playEnd() {
  [392, 523, 659].forEach((f, i) => blip(f, i * 0.12, 0.2, 'triangle', 0.12));
}
