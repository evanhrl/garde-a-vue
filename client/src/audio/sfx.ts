// Effets sonores générés à la volée (Web Audio), sans fichier à télécharger.
// Ils pourront être remplacés plus tard par des sons de banques gratuites.

import { settings } from "../settings.ts";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let ambienceStarted = false;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = settings.get().volume;
      master.connect(ctx.destination);
      settings.subscribe(() => {
        if (master) master.gain.value = settings.get().volume;
      });
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function env(c: AudioContext, peak: number, attack: number, decay: number, at = c.currentTime) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(master!);
  return g;
}

function tone(freq: number, type: OscillatorType, peak: number, decay: number, delay = 0, slideTo?: number) {
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delay;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + decay);
  o.connect(env(c, peak, 0.005, decay, at));
  o.start(at);
  o.stop(at + decay + 0.05);
}

function noise(peak: number, decay: number, filter: number, delay = 0, type: BiquadFilterType = "lowpass") {
  const c = ac();
  if (!c) return;
  const at = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, decay + 0.1);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = filter;
  src.connect(f);
  f.connect(env(c, peak, 0.002, decay, at));
  src.start(at);
}

export const sfx = {
  unlock() {
    ac();
  },
  gunshot() {
    noise(1.0, 0.45, 2500);
    noise(0.6, 0.9, 400);
    tone(110, "sine", 0.8, 0.35, 0, 40);
  },
  click() {
    tone(1800, "square", 0.25, 0.03);
    tone(900, "square", 0.2, 0.04, 0.04);
  },
  hammer() {
    tone(500, "triangle", 0.2, 0.06);
  },
  bullet(i = 0) {
    tone(2200 + i * 90, "triangle", 0.12, 0.12, i * 0.12);
  },
  item() {
    tone(660, "sine", 0.2, 0.12);
    tone(990, "sine", 0.18, 0.15, 0.08);
  },
  heal() {
    tone(300, "sine", 0.25, 0.15, 0, 500);
    tone(400, "sine", 0.2, 0.15, 0.15, 700);
  },
  spoiled() {
    tone(220, "sawtooth", 0.2, 0.4, 0, 90);
  },
  siren() {
    for (let i = 0; i < 3; i++) {
      tone(700, "sine", 0.12, 0.25, i * 0.5, 950);
      tone(950, "sine", 0.12, 0.25, i * 0.5 + 0.25, 700);
    }
  },
  shuffle() {
    for (let i = 0; i < 8; i++) noise(0.15, 0.06, 3000, i * 0.07, "bandpass");
  },
  cuffs() {
    tone(1400, "square", 0.12, 0.08);
    tone(1700, "square", 0.12, 0.08, 0.1);
    noise(0.2, 0.2, 5000, 0.05, "highpass");
  },
  ui() {
    tone(500, "triangle", 0.1, 0.05);
  },
  turn() {
    tone(440, "sine", 0.15, 0.2);
    tone(554, "sine", 0.15, 0.25, 0.12);
  },
  tick() {
    tone(1200, "square", 0.06, 0.02);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, "triangle", 0.2, 0.3, i * 0.15));
  },
  /** Ambiance : bourdonnement du néon + sirène lointaine de temps en temps. */
  startAmbience() {
    const c = ac();
    if (!c || ambienceStarted) return;
    ambienceStarted = true;
    const hum = c.createOscillator();
    hum.type = "sawtooth";
    hum.frequency.value = 50;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 180;
    const g = c.createGain();
    g.gain.value = 0.025;
    hum.connect(f).connect(g).connect(master!);
    hum.start();
    // Grésillement aléatoire du néon
    setInterval(() => {
      if (Math.random() < 0.35) noise(0.05, 0.08, 4000, 0, "bandpass");
    }, 900);
    // Sirène lointaine
    const far = () => {
      const c2 = ac();
      if (c2) {
        const at = c2.currentTime;
        const o = c2.createOscillator();
        o.type = "sine";
        const lfo = c2.createOscillator();
        lfo.frequency.value = 0.8;
        const lfoGain = c2.createGain();
        lfoGain.gain.value = 120;
        lfo.connect(lfoGain).connect(o.frequency);
        o.frequency.value = 800;
        const gg = c2.createGain();
        gg.gain.setValueAtTime(0, at);
        gg.gain.linearRampToValueAtTime(0.025, at + 2);
        gg.gain.linearRampToValueAtTime(0, at + 7);
        o.connect(gg).connect(master!);
        o.start(at);
        lfo.start(at);
        o.stop(at + 7.2);
        lfo.stop(at + 7.2);
      }
      setTimeout(far, 25000 + Math.random() * 30000);
    };
    setTimeout(far, 8000);
  },
};
