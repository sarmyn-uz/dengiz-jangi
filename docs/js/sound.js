// Ovoz fayllarisiz, WebAudio bilan yasalgan effektlar.
import * as music from './music.js';

let ctx;
export let enabled = localStorage.getItem('dj-sound') !== 'off';

export function toggle() {
  enabled = !enabled;
  localStorage.setItem('dj-sound', enabled ? 'on' : 'off');
  return enabled;
}

// Brauzer ovozga faqat bosishdan keyin ruxsat beradi; sensorli ekranda bu barmoq ko'tarilganda sodir bo'ladi.
function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    music.attach(ctx);
  }
  if (ctx.state !== 'running') ctx.resume();
}
for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, wake);

// Ilova fonga o'tsa hamma ovoz to'xtaydi.
export function background(hidden) {
  if (!ctx) return;
  if (hidden) ctx.suspend();
  else ctx.resume();
}
document.addEventListener('visibilitychange', () => background(document.hidden));

function noise(dur, from, to, vol, at = 0) {
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

function tone(type, from, to, dur, vol, at = 0) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

const SOUNDS = {
  fire: () => tone('sine', 900, 280, 0.35, 0.08),
  miss: () => { noise(0.45, 2600, 350, 0.35); tone('sine', 320, 110, 0.18, 0.15); },
  hit: () => { noise(0.5, 1500, 80, 0.8); tone('triangle', 170, 40, 0.35, 0.5); },
  sunk: () => { SOUNDS.hit(); noise(0.9, 900, 60, 0.7, 0.18); tone('sawtooth', 420, 70, 0.8, 0.1, 0.15); },
  torpedo: () => { noise(1, 500, 1400, 0.25); tone('sawtooth', 70, 130, 0.9, 0.08); },
  air: () => { tone('sawtooth', 95, 150, 0.6, 0.12); tone('sawtooth', 150, 80, 0.7, 0.12, 0.55); tone('sine', 1500, 400, 0.5, 0.05, 0.2); },
  jet: () => { SOUNDS.air(); noise(1.1, 300, 1100, 0.3); tone('sawtooth', 120, 210, 0.9, 0.1, 0.1); },
  flak: () => { [0, 0.09, 0.18].forEach((at) => noise(0.12, 2200, 500, 0.4, at)); noise(0.9, 1300, 60, 0.8, 0.25); tone('sawtooth', 380, 60, 1, 0.12, 0.3); },
  radar: () => [0, 0.5].forEach((at) => tone('sine', 1250, 1180, 0.45, 0.16, at)),
  scan: () => tone('sine', 880, 1320, 0.18, 0.15),
  mine: () => { SOUNDS.hit(); noise(0.6, 3000, 300, 0.3, 0.1); },
  pick: () => tone('triangle', 420, 620, 0.07, 0.15),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.28, 0.22, i * 0.13)),
  lose: () => [392, 349, 294, 196].forEach((f, i) => tone('triangle', f, f * 0.97, 0.35, 0.2, i * 0.18)),
};

export const play = (name) => enabled && ctx?.state === 'running' && SOUNDS[name]();
