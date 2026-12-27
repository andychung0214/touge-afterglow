import { contact, Driver, type Input, type Mode, type Setup } from './drive';
import type { Track } from './track';
import type { RaceState, RaceLink } from './network';
import type { Soundtrack } from './audio';
import { RoadView, Stage } from './render';
import type { Detail } from './detail';

export interface RaceOptions {
  mode: Mode;
  track: Track;
  setups: Setup[];
  quality: number;
  adaptive: boolean;
  guide: boolean;
  best?: number;
  sound: Soundtrack;
  link?: RaceLink;
  touch: boolean;
  notify: () => void;
  done: () => void;
}

export class Session {
  drivers: Driver[];
  view: RoadView;
  cockpit = [false, false];
  held = new Set<string>();
  paused = false;
  message = '';
  time = 0;
  private previous = 0;
  private frame = 0;
  private accumulator = 0;
  private snapshot?: RaceState;
  private received = 0;
  constructor(
    stage: Stage,
    hud: HTMLCanvasElement,
    readonly opt: RaceOptions,
    detail?: Detail,
  ) {
    const { mode, track, setups, quality, guide, best, link } = opt;
    const lane = mode === 'time' ? 0 : link && !link.isHost ? 2 : -2;
    this.drivers = setups.map((setup, i) => new Driver(setup, i ? -lane : lane));
    this.view = new RoadView(
      stage,
      hud,
      track,
      mode,
      this.drivers,
      quality,
      guide,
      best,
      detail,
      opt.adaptive,
    );
    this.view.render(0, 0, this.cockpit, opt.touch);
  }
  get online() {
    return this.opt.mode === 'online';
  }
  start(seconds = 3) {
    this.time = -seconds;
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  receive(state: RaceState) {
    this.snapshot = state;
    this.received = performance.now();
  }
  pause() {
    this.held.clear();
    this.paused = !this.paused;
    this.previous = performance.now();
    this.opt.sound.silence();
    this.opt.notify();
  }
  camera(index = 0) {
    this.cockpit[index] = !this.cockpit[index];
    this.opt.sound.cue(720);
  }
  input(index: number): Input {
    const down = (code: string) => this.held.has(code);
    const arrows = index === 1 || this.opt.mode !== 'duel';
    const letters = index === 0;
    const action = (a: string, b: string) => (arrows && down(b)) || (letters && down(a));
    return {
      steer: Number(action('KeyD', 'ArrowRight')) - Number(action('KeyA', 'ArrowLeft')),
      throttle: action('KeyW', 'ArrowUp'),
      brake: action('KeyS', 'ArrowDown'),
      handbrake: action('Space', 'ShiftRight') || (index === 1 && down('Enter')),
    };
  }
  private step(dt: number) {
    const { track, mode } = this.opt;
    const [a, b] = this.drivers;
    a.drive(track, this.input(0), dt, b);
    if (mode === 'story') b.rival(track, dt, track.id, a);
    if (mode === 'duel') b.drive(track, this.input(1), dt, a);
    if (b && !this.online) contact(a, b, track.width);
    if (this.online && this.snapshot) {
      const s = this.snapshot;
      const distance = s.distance + s.speed * Math.min(0.15, (performance.now() - this.received) / 1000);
      const next = b.distance + b.speed * dt;
      Object.assign(b, s);
      b.distance = s.finish
        ? track.length
        : Math.min(track.length, next + (distance - next) * Math.min(1, dt * 17));
      b.offset = s.offset;
    }
    for (const d of this.drivers) {
      if (d === b && this.online) continue;
      if (!d.finish && d.distance >= track.length) {
        d.finish = this.time - Math.min(dt, (d.distance - track.length) / Math.max(d.speed, 1));
        d.distance = track.length;
        this.opt.sound.cue(1100, 0.5);
      }
    }
  }
  private tick = (now: number) => {
    const { sound, mode, touch, link, notify, done } = this.opt;
    const dt = Math.max(0, Math.min((now - this.previous) / 1000, this.online ? 5 : 0.25));
    this.previous = now;
    if (!this.paused || this.online) {
      const [a, b] = this.drivers;
      this.accumulator += dt;
      const interval = 1 / 120;
      while (this.accumulator >= interval) {
        this.accumulator -= interval;
        this.time += interval;
        if (this.time > 0) this.step(interval);
      }
      if (this.time > 0) link?.send(a);
      const finished = !!a.finish && (!b || mode === 'story' || !!b.finish);
      const banner =
        this.time < 0
          ? String(Math.ceil(-this.time))
          : this.time < 0.85
            ? 'GO!'
            : a.finish && mode === 'online'
              ? '等待對手完賽'
              : mode === 'duel' && (a.finish || b.finish)
                ? (a.finish ? 'P1' : 'P2') + ' 完賽'
                : '';
      if (this.message !== banner) {
        this.message = banner;
        if (banner && this.time < 1) sound.cue(this.time < 0 ? 550 : 1100, 0.25);
        notify();
      }
      sound.drive(a, this.input(0).throttle);
      this.view.render(dt, Math.max(0, this.time), this.cockpit, touch);
      if (finished) {
        this.held.clear();
        sound.silence();
        done();
        return;
      }
    }
    this.frame = requestAnimationFrame(this.tick);
  };
  dispose() {
    cancelAnimationFrame(this.frame);
    this.opt.sound.silence();
    this.view.dispose();
    this.held.clear();
  }
}
