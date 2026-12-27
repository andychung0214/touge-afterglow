import { ChangeDetectorRef, Component, ElementRef, HostListener, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Icon } from './icon';
import { chapters, clamp, clock, fleet, specs, stock, type Mode, type Setup } from './game/drive';
import { tracks, type Track } from './game/track';
import { Soundtrack } from './game/audio';
import { RaceLink } from './game/network';
import { fitRaceViewport } from './game/race-viewport';
import { prepare as prepareDetail, useDetail, type SceneMode } from './game/detail';
import type { Session } from './game/session';
import type { Stage, Showroom } from './game/render';

type Screen = 'home' | 'setup' | 'garage' | 'ranking' | 'lobby' | 'race' | 'result' | 'loading';
type Score = { car: number; time: number; drift: number; mode: Mode; date: string };
const slot = 'touge-afterglow-v1';
function mapLine(track: Track) {
  const points = Array.from({ length: 321 }, (_, i) => track.sample((track.length * i) / 320));
  const xx = points.map((p) => p.x),
    yy = points.map((p) => p.z);
  const x = Math.min(...xx),
    y = Math.min(...yy),
    w = Math.max(...xx) - x,
    h = Math.max(...yy) - y;
  const k = Math.min(256 / w, 130 / h);
  const coords = points.map((p) => [(p.x - x - w / 2) * k + 140, (p.z - y - h / 2) * k + 75]);
  return {
    path: 'M' + coords.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' L'),
    start: coords[0],
    end: coords[320],
  };
}

@Component({
  selector: 'race-app',
  imports: [FormsModule, Icon, MatSlideToggleModule],
  templateUrl: './app.html',
})
export class App {
  @ViewChild('gl', { static: true }) gl!: ElementRef<HTMLCanvasElement>;
  @ViewChild('hud', { static: true }) hud!: ElementRef<HTMLCanvasElement>;
  private cd = inject(ChangeDetectorRef);
  private stage?: Stage;
  private garage?: Showroom;
  private token = 0;
  private dragStart?: number;
  private tipTimer?: number;
  private currentScreen: Screen = 'home';
  private releaseViewport?: () => void;
  get screen() {
    return this.currentScreen;
  }
  set screen(value: Screen) {
    if (value === 'race' && !this.releaseViewport) {
      this.releaseViewport = fitRaceViewport(this.gl.nativeElement.parentElement!);
    } else if (value !== 'race' && this.releaseViewport) {
      this.releaseViewport();
      this.releaseViewport = undefined;
    }
    this.currentScreen = value;
    this.gl?.nativeElement.parentElement?.scrollTo(0, 0);
  }
  ngOnDestroy() {
    this.releaseViewport?.();
    this.stop();
    clearTimeout(this.tipTimer);
  }
  from: Screen = 'home';
  dialog: '' | 'settings' | 'help' = '';
  mode: Mode = 'story';
  menu = [
    { label: '單人劇情', en: 'STORY MODE', icon: 'Flag', id: 'story' },
    { label: '計時挑戰', en: 'TIME ATTACK', icon: 'Timer', id: 'time' },
    { label: '雙人對戰', en: 'LOCAL BATTLE', icon: 'Users', id: 'duel' },
    { label: '連線競技', en: 'ONLINE RACE', icon: 'Globe', id: 'online' },
  ] as const;
  focus = 0;
  tracks = tracks;
  fleet = fleet;
  chapters = chapters;
  clock = clock;
  routes = tracks.map(mapLine);
  conditions = ['暮色', '紅葉', '月夜', '夕照', '深夜', '晴空'];
  trackId = 0;
  unlocked = 0;
  cars = [0, 1];
  player = 0;
  builds = [fleet.map((_, i) => stock(i)), fleet.map((_, i) => stock(i))];
  palette = [undefined, '#e6e8ee', '#333643', '#f13928', '#ffc119', '#3475dc', '#61af96', '#813ba1'];
  paintNames = ['原廠', '珍珠白', '鐵灰', '朱紅', '琥珀黃', '群青', '薄荷綠', '紫藤'];
  mods = [
    { key: 'engine', label: '引擎調校', choices: ['原廠', '一階', '二階'] },
    { key: 'tires', label: '輪胎配方', choices: ['街道', '運動', '熱熔'] },
    { key: 'gears', label: '終傳齒比', choices: ['標準', '密齒', '極短'] },
  ] as const;
  sound = new Soundtrack();
  quality = 1080;
  sceneMode: SceneMode = 'auto';
  guide = false;
  touch = matchMedia('(pointer: coarse)').matches;
  fullscreen = false;
  scores: Score[][] = tracks.map(() => []);
  newBest = false;
  won = false;
  session?: Session;
  link?: RaceLink;
  private keys = new Map<number, string>();
  code = '';
  exchange = '';
  manual = false;
  toast = '';
  error = '';
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(slot) ?? 'null');
      if (saved) {
        this.cars = saved.cars;
        this.builds = saved.builds;
        this.unlocked = saved.unlocked;
        this.guide = saved.guide;
        this.touch = saved.touch ?? this.touch;
        this.quality = saved.quality;
        this.sceneMode = saved.sceneMode ?? 'auto';
        this.scores = saved.scores;
        Object.assign(this.sound, saved.audio);
        this.sound.adjust();
      }
    } catch {
      this.tip('無法讀取本機紀錄，將使用預設設定。');
    }
  }
  save() {
    const { muted, volume, effects } = this.sound;
    this.sound.adjust();
    try {
      localStorage.setItem(
        slot,
        JSON.stringify({
          cars: this.cars,
          builds: this.builds,
          unlocked: this.unlocked,
          guide: this.guide,
          touch: this.touch,
          quality: this.quality,
          sceneMode: this.sceneMode,
          scores: this.scores,
          audio: { muted, volume, effects },
        }),
      );
    } catch {
      this.tip('瀏覽器無法儲存本機紀錄。');
    }
  }
  notify = () => this.cd.markForCheck();
  get track() {
    return tracks[this.trackId];
  }
  get chapter() {
    return chapters[this.trackId];
  }
  get route() {
    return this.routes[this.trackId];
  }
  get setup() {
    return this.builds[this.player][this.cars[this.player]];
  }
  get stats() {
    return specs(this.setup);
  }
  get info() {
    return this.menu.find((s) => s.id === this.mode)!;
  }
  get driver() {
    return this.session!.drivers[0];
  }
  get opponent() {
    return this.session!.drivers[1];
  }
  get best() {
    return this.scores[this.trackId][0]?.time;
  }
  get duel() {
    return this.mode === 'duel';
  }
  tip(text: string) {
    this.toast = text;
    this.notify();
    clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => {
      this.toast = '';
      this.notify();
    }, 3200);
  }
  @HostListener('document:pointerdown')
  unlock() {
    this.sound.unlock();
  }
  mute() {
    this.sound.muted = !this.sound.muted;
    this.save();
    if (!this.sound.muted) this.sound.unlock();
  }
  async full() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      this.tip('此瀏覽器無法進入全螢幕。');
    }
  }
  @HostListener('document:fullscreenchange')
  changed() {
    this.fullscreen = !!document.fullscreenElement;
  }
  @HostListener('window:blur')
  blur() {
    if (this.screen === 'race' && this.session) {
      this.releaseKeys();
      if (!this.session.paused && !this.session.online) this.session.pause();
    }
  }
  @HostListener('document:visibilitychange')
  visibility() {
    if (document.hidden) {
      this.blur();
      this.sound.music.pause();
    } else if (!this.sound.music.paused || this.sound.music.currentTime > 0) this.sound.unlock();
  }
  @HostListener('document:keyup', ['$event'])
  up(e: KeyboardEvent) {
    this.session?.held.delete(e.code);
  }
  @HostListener('document:keydown', ['$event'])
  key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    this.sound.unlock();
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.back();
      return;
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || this.dialog)
      return;
    if (this.screen === 'race' && this.session) {
      const s = this.session;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code))
        e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'KeyP') {
        s.pause();
        return;
      }
      if (s.paused) return;
      if (e.code === 'KeyC') s.camera();
      if (e.code === 'KeyM' && this.duel) s.camera(1);
      if (e.code === 'KeyR' && !s.online) {
        this.start();
        return;
      }
      s.held.add(e.code);
      return;
    }
    if (e.code === 'Tab' || e.repeat) return;
    const delta =
      e.code === 'ArrowUp' || e.code === 'ArrowLeft'
        ? -1
        : e.code === 'ArrowDown' || e.code === 'ArrowRight'
          ? 1
          : 0;
    if (this.screen === 'home') {
      if (delta) {
        e.preventDefault();
        this.focus = (this.focus + delta + 6) % 6;
        this.sound.cue(480);
        (document.activeElement as HTMLElement)?.blur();
      } else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        this.select(this.focus);
      }
    } else if (this.screen === 'setup' || this.screen === 'ranking') {
      if (delta) {
        e.preventDefault();
        this.chooseTrack(this.trackId + delta);
      }
      if (this.screen === 'setup' && e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        this.start();
      }
    } else if (this.screen === 'garage' && delta) {
      e.preventDefault();
      this.cycle(delta);
    }
  }
  press(e: PointerEvent, key: string) {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    this.keys.set(e.pointerId, key);
    this.session?.held.add(key);
    el.classList.add('pushed');
  }
  release(e: PointerEvent) {
    const key = this.keys.get(e.pointerId);
    this.keys.delete(e.pointerId);
    if (key && [...this.keys.values()].includes(key)) return;
    if (key) this.session?.held.delete(key);
    (e.currentTarget as HTMLElement).classList.remove('pushed');
  }
  releaseKeys() {
    this.session?.held.clear();
    this.keys.clear();
    this.gl.nativeElement.parentElement
      ?.querySelectorAll('.touch .pushed')
      .forEach((el) => el.classList.remove('pushed'));
  }
  select(index: number) {
    this.focus = index;
    this.sound.cue(840);
    if (index === 4) {
      void this.showGarage(0);
      return;
    }
    if (index === 5) {
      this.screen = 'ranking';
      return;
    }
    this.mode = this.menu[index].id;
    if (this.mode === 'story') this.trackId = Math.min(this.unlocked, 5);
    this.screen = 'setup';
  }
  chooseTrack(index: number) {
    const next = (index + 6) % 6;
    if (this.screen === 'setup' && this.mode === 'story' && next > this.unlocked) {
      this.tip('擊敗上一章的對手即可解鎖。');
      return;
    }
    this.trackId = next;
    this.sound.cue(490);
  }
  private async stageReady() {
    this.notify();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { Stage } = await import('./game/render');
    return (this.stage ??= new Stage(this.gl.nativeElement));
  }
  private failure(e: unknown) {
    console.error(e);
    this.stop();
    this.error = '無法載入 3D 畫面。請確認已啟用 WebGL 2 與硬體加速，再重新整理。';
    this.screen = 'home';
    this.notify();
  }
  async showGarage(player: number) {
    this.from = this.screen;
    this.screen = 'garage';
    this.player = player;
    const token = ++this.token;
    try {
      const stage = await this.stageReady();
      const { Showroom } = await import('./game/render');
      if (token === this.token) this.garage = new Showroom(stage, this.setup);
    } catch (e) {
      if (token === this.token) this.failure(e);
    }
  }
  drag(e: PointerEvent) {
    if (!this.garage) return;
    if (e.type === 'pointerdown') {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      this.garage.dragging = true;
      this.dragStart = e.clientX;
    } else if (e.type === 'pointermove' && this.dragStart !== undefined) {
      this.garage.spin += (e.clientX - this.dragStart) * 0.012;
      this.dragStart = e.clientX;
    } else if (e.type !== 'pointermove') {
      this.garage.dragging = false;
      this.dragStart = undefined;
    }
  }
  cycle(step: number) {
    this.cars[this.player] = (this.cars[this.player] + 6 + step) % 6;
    this.paint(this.setup.paint);
  }
  paint(color?: string) {
    this.setup.paint = color;
    this.garage?.change(this.setup);
    this.save();
    this.sound.cue(590);
  }
  resetSetup() {
    this.builds[this.player][this.setup.car] = stock(this.setup.car);
    this.paint();
  }
  back() {
    if (this.dialog) {
      this.dialog = '';
      return;
    }
    if (this.error) {
      this.error = '';
      return;
    }
    if (this.screen === 'garage') {
      this.garage?.dispose();
      this.garage = undefined;
      this.token++;
      this.screen = this.from;
      this.player = 0;
    } else if (this.screen === 'race') {
      this.releaseKeys();
      this.session?.pause();
    } else if (this.screen === 'lobby' || this.screen === 'result' || this.screen === 'loading')
      this.returnSetup();
    else this.screen = 'home';
    this.sound.cue(380);
  }
  stop() {
    this.token++;
    this.releaseKeys();
    this.session?.dispose();
    this.session = undefined;
    this.link?.close();
    this.link = undefined;
    this.garage?.dispose();
    this.garage = undefined;
  }
  returnSetup() {
    this.stop();
    this.screen = 'setup';
    this.notify();
  }
  home() {
    this.stop();
    this.screen = 'home';
    this.notify();
  }
  async prepare() {
    this.screen = 'loading';
    const token = ++this.token;
    const setups: Setup[] = [this.setup];
    if (this.mode === 'story') setups.push(stock(this.chapter.car));
    if (this.duel) setups.push(this.builds[1][this.cars[1]]);
    if (this.link?.remote) {
      const opp = this.link.remote;
      if (!this.link.isHost) this.trackId = opp.track;
      setups.push({ ...stock(opp.car), paint: opp.paint });
    }
    const enhanced = useDetail(this.sceneMode);
    const [stage, { Session }, detail] = await Promise.all([
      this.stageReady(),
      import('./game/session'),
      enhanced ? prepareDetail(this.track) : undefined,
    ]);
    if (token !== this.token) return;
    if (enhanced && !detail) this.tip('寫實材質載入逾時或失敗，這場比賽改用經典場景。');
    this.session = new Session(
      stage,
      this.hud.nativeElement,
      {
        mode: this.mode,
        track: this.track,
        setups,
        quality: this.quality,
        adaptive: this.sceneMode === 'auto',
        guide: this.guide,
        best: this.best,
        sound: this.sound,
        link: this.link,
        touch: this.touch,
        notify: this.notify,
        done: () => this.finish(),
      },
      detail,
    );
  }
  begin(seconds = 3) {
    if (!this.session) return;
    this.screen = 'race';
    this.session.start(seconds);
    this.notify();
  }
  async start() {
    this.stop();
    this.sound.cue(780, 0.16);
    if (this.mode === 'online') {
      this.lobby();
      return;
    }
    try {
      await this.prepare();
      if (this.screen === 'loading') this.begin();
    } catch (e) {
      this.failure(e);
    }
  }
  lobby() {
    this.screen = 'lobby';
    this.manual = false;
    this.code = '';
    this.exchange = '';
    this.link = new RaceLink(
      { car: this.setup.car, paint: this.setup.paint, track: this.trackId },
      {
        change: this.notify,
        prepare: () => this.prepare(),
        start: (seconds) => this.begin(seconds),
        state: (s) => this.session?.receive(s),
        error: (text) => {
          if (this.screen === 'result') return;
          if (this.screen === 'race' || this.screen === 'loading') this.returnSetup();
          this.tip(text);
        },
      },
    );
  }
  async copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      this.tip('已複製到剪貼簿。');
    } catch {
      this.tip('請選取文字後手動複製。');
    }
  }
  finish() {
    this.screen = 'result';
    const a = this.driver,
      b = this.opponent;
    this.won = !b?.finish || a.finish! < b.finish;
    this.newBest = !this.best || a.finish! < this.best;
    if (this.mode === 'story' && this.won) this.unlocked = Math.max(this.unlocked, this.trackId + 1);
    const list = this.scores[this.trackId];
    for (const d of this.duel ? [a, b] : [a]) {
      list.push({
        car: d.setup.car,
        time: d.finish!,
        drift: Math.floor(d.points),
        mode: this.mode,
        date: new Date().toLocaleDateString('zh-TW'),
      });
    }
    list.sort((x, y) => x.time - y.time);
    list.length = Math.min(list.length, 10);
    this.save();
    this.notify();
  }
  next() {
    this.returnSetup();
    this.trackId = clamp(this.trackId + 1, 0, 5);
  }
}
