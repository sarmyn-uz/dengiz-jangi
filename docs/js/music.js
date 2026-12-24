// Fon musiqasi: leohpaz, "Ocean music pack" (CC BY 4.0), MP3 ga siqilgan.
// Fayl boshida trek oxiridan 0,1 s qo'shilgan, shuning uchun takrorlash chok bilinmaydi.
const TRACKS = {
  sea: { url: 'audio/sea.mp3', dur: 3560073 / 44100 },
  battle: { url: 'audio/battle.mp3', dur: 32 },
};
const PRE = 0.1;
const VOLUME = 0.3;
const FADE = 1.4;

let ctx = null;
let want = 'sea';
let now = null; // { name, src, gain }
const buffers = {};
export let enabled = localStorage.getItem('dj-music') !== 'off';

const load = (name) => (buffers[name] ??= fetch(TRACKS[name].url)
  .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
  .then((data) => new Promise((ok, no) => ctx.decodeAudioData(data, ok, no)))
  .catch(() => { delete buffers[name]; return null; })); // musiqasiz ham o'yin ishlayveradi

function stop() {
  if (!now) return;
  const { src, gain } = now;
  now = null;
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
  src.stop(ctx.currentTime + FADE * 1.5);
}

async function sync() {
  if (!ctx) return;
  if (!enabled) return stop();
  if (now?.name === want) return;
  const name = want;
  const buffer = await load(name);
  // Yuklanguncha ekran almashgan yoki musiqa o'chirilgan bo'lishi mumkin.
  if (!buffer || !enabled || want !== name || now?.name === name) return;
  stop();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = PRE;
  src.loopEnd = PRE + TRACKS[name].dur;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.setTargetAtTime(VOLUME, ctx.currentTime, FADE / 3);
  src.connect(gain).connect(ctx.destination);
  src.start(0, PRE);
  now = { name, src, gain };
}

export function attach(audio) {
  ctx = audio;
  sync();
}

export function play(name) {
  want = name;
  sync();
}

export function toggle() {
  enabled = !enabled;
  localStorage.setItem('dj-music', enabled ? 'on' : 'off');
  sync();
  return enabled;
}

export const state = () => ({ track: now?.name ?? null, ctx: ctx?.state ?? null });
