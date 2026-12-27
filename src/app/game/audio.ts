import type { Driver } from './drive';

export class Soundtrack {
  music = new Audio('redline.mp3');
  private context?: AudioContext;
  private motor?: GainNode;
  private slide?: GainNode;
  private notes: OscillatorNode[] = [];
  muted = false;
  volume = 0.52;
  effects = 0.67;
  constructor() {
    this.music.loop = true;
    this.music.preload = 'none';
    this.adjust();
  }
  adjust() {
    this.music.volume = this.muted ? 0 : this.volume * 0.78;
    if (this.muted) this.silence();
  }
  unlock() {
    if (this.muted) return;
    if (this.music.paused) void this.music.play().catch(() => {});
    if (!this.context && window.AudioContext) {
      const ac = (this.context = new AudioContext());
      const g = (this.motor = ac.createGain());
      g.gain.value = 0;
      const filter = ac.createBiquadFilter();
      filter.frequency.value = 680;
      filter.Q.value = 1.3;
      g.connect(filter).connect(ac.destination);
      this.notes = [1, 2, 3].map((n) => {
        const voice = ac.createOscillator();
        voice.type = n === 2 ? 'sawtooth' : 'triangle';
        const a = ac.createGain();
        a.gain.value = 0.8 / n;
        voice.connect(a).connect(g);
        voice.start();
        return voice;
      });
      const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const tire = ac.createBiquadFilter();
      tire.type = 'bandpass';
      tire.frequency.value = 1940;
      tire.Q.value = 6;
      this.slide = ac.createGain();
      this.slide.gain.value = 0;
      src.connect(tire).connect(this.slide).connect(ac.destination);
      src.start();
    }
    void this.context?.resume().catch(() => {});
  }
  cue(hz = 600, duration = 0.06) {
    const ac = this.context;
    if (!ac || this.muted) return;
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.type = 'triangle';
    o.frequency.value = hz;
    g.gain.value = 0.2 * this.effects;
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + duration);
  }
  drive(d: Driver, gas: boolean) {
    const ac = this.context;
    if (!ac || this.muted || d.finish) {
      this.silence();
      return;
    }
    const t = ac.currentTime;
    const freq = (d.rpm / 60) * [1, 1.28, 0.78, 1.19, 1, 0.98][d.setup.car];
    this.notes.forEach((o, i) => o.frequency.setTargetAtTime(freq * [1, 2.02, 3.99][i], t, 0.045));
    this.motor?.gain.setTargetAtTime((gas ? 0.19 : 0.084) * this.effects, t, 0.038);
    this.slide?.gain.setTargetAtTime((d.hit > 0.3 ? 0.58 : d.drift ? 0.35 : 0) * this.effects, t, 0.025);
  }
  silence() {
    const t = this.context?.currentTime ?? 0;
    this.motor?.gain.setTargetAtTime(0, t, 0.028);
    this.slide?.gain.setTargetAtTime(0, t, 0.025);
  }
}
