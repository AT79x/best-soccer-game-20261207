// SENJA FC — sound. One job: synthesized WebAudio only (kick thud, whistle,
// crowd bed, goal cheer). No audio assets, no network. Silent in Node.
let ctx = null;
let muted = false;
let crowdGain = null;
let crowdSrc = null;

function ac() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setMuted(m) {
  muted = m;
  if (crowdGain) crowdGain.gain.value = m ? 0 : 0.05;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur);
}

export function kickSound(power) {
  tone(120 - power * 0.5, 0.12, 'sine', 0.5, 50);
  tone(900, 0.05, 'square', 0.08);
}

export function passSound() {
  tone(300, 0.07, 'triangle', 0.25, 180);
}

export function tackleSound() {
  tone(180, 0.09, 'sawtooth', 0.2, 90);
}

export function whistle(times = 1) {
  for (let i = 0; i < times; i++) {
    setTimeout(() => tone(2200, 0.22, 'square', 0.12), i * 260);
  }
}

export function goalCheer() {
  if (muted) return;
  const c = ac();
  if (!c) return;
  // Noise burst = crowd roar.
  const len = c.sampleRate * 1.2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.5;
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.setValueAtTime(0.35, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 1.2);
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
  src.connect(f).connect(g).connect(c.destination);
  src.start();
  tone(523, 0.5, 'triangle', 0.2);
  tone(659, 0.5, 'triangle', 0.2);
  tone(784, 0.7, 'triangle', 0.25);
}

export function startCrowdBed() {
  if (muted) return;
  const c = ac();
  if (!c || crowdSrc) return;
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.12;
  crowdSrc = c.createBufferSource();
  crowdSrc.buffer = buf;
  crowdSrc.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 500;
  crowdGain = c.createGain();
  crowdGain.gain.value = 0.05;
  crowdSrc.connect(f).connect(crowdGain).connect(c.destination);
  crowdSrc.start();
}
