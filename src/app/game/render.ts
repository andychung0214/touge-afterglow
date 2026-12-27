import * as T from 'three';
import { createCar } from './cars';
import { createScenery } from './scenery';
import { apex, clamp, Driver, type Setup, type Mode } from './drive';
import type { Track } from './track';
import { drawHud } from './hud';
import type { Detail } from './detail';
import { FrameBudget } from './frame-budget';

function release(node: T.Object3D) {
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  node.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.Line || child instanceof T.Sprite) {
      child.geometry.dispose();
      for (const m of [child.material].flat()) materials.add(m);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value);
    material.dispose();
  }
  textures.forEach((t) => t.dispose());
  node.clear();
}

export class Stage {
  scene = new T.Scene();
  renderer: T.WebGLRenderer;
  camera = new T.PerspectiveCamera(54, 1, 0.09, 800);
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0, 0);
  }
  resize(quality: number, resolution = 1) {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const scale = Math.min(
      window.devicePixelRatio || 1,
      quality / Math.min(w, h),
      (quality * 16) / 9 / Math.max(w, h),
    );
    // 只降低 3D 緩衝區，保留儀表的完整解析度。長邊至少保留 960 像素或原始尺寸。
    const ratio = Math.min(1, Math.max(resolution, 960 / (Math.max(w, h) * scale)));
    const width = Math.floor(w * scale * ratio);
    const height = Math.floor(h * scale * ratio);
    if (width && height && (canvas.width !== width || canvas.height !== height)) {
      this.renderer.setSize(width, height, false);
    }
    return scale;
  }
  clear() {
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, this.renderer.domElement.width, this.renderer.domElement.height);
    release(this.scene);
    this.scene = new T.Scene();
    this.renderer.clear();
    this.renderer.renderLists.dispose();
  }
}

export class Showroom {
  private frame = 0;
  private car?: ReturnType<typeof createCar>;
  spin = 0.64;
  dragging = false;
  constructor(
    private stage: Stage,
    setup: Setup,
  ) {
    stage.clear();
    const scene = stage.scene;
    const key = new T.DirectionalLight(0xffebcc, 2.25);
    key.position.set(4, 6, -4);
    const rim = new T.DirectionalLight(0xe4ecff, 2.3);
    rim.position.set(-2, 3, 4);
    scene.add(key, rim, new T.HemisphereLight(0xe5edff, 0x998c99, 1.78));
    for (const [radius, thickness, color, opacity] of [
      [3, 0.014, 0xb8cfff, 0.55],
      [2.92, 0.006, 0x95baff, 0.38],
      [2.86, 0.035, 0xff4a27, 0.85],
      [0, 3.06, 0x293042, 0.94],
    ]) {
      const ring = new T.Mesh(
        new T.RingGeometry(radius, radius + thickness, 128),
        new T.MeshBasicMaterial({ color, transparent: true, opacity }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = radius === 0 ? -0.012 : 0;
      scene.add(ring);
    }
    this.change(setup);
    const paint = () => {
      this.frame = requestAnimationFrame(paint);
      const { camera, renderer } = this.stage;
      this.stage.resize(1080);
      const { width, height } = renderer.domElement;
      camera.aspect = width / height;
      camera.fov = 32;
      camera.updateProjectionMatrix();
      const r = 6.2 * Math.max(1, 1.68 / camera.aspect);
      camera.position.set(-Math.sin(this.spin) * r, 0.7 + r * 0.24, -Math.cos(this.spin) * r);
      camera.lookAt(0, 0.6, 0);
      if (!this.dragging) this.spin += 0.0023;
      renderer.render(scene, camera);
    };
    paint();
  }
  change(setup: Setup) {
    if (this.car) {
      this.stage.scene.remove(this.car.root);
      release(this.car.root);
    }
    this.car = createCar(setup.car, setup.paint);
    this.stage.scene.add(this.car.root);
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    this.stage.clear();
  }
}

function racingLine(scene: T.Scene, track: Track) {
  const markers = new T.InstancedMesh(
    new T.PlaneGeometry(0.24, 2.3).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false }),
    Math.ceil(track.length / 4),
  );
  const matrix = new T.Object3D();
  for (let i = 0; i < markers.count; i++) {
    const d = i * 4,
      p = track.sample(d),
      x = apex(track, d);
    matrix.position.set(p.x + x * Math.cos(p.yaw), p.y + 0.036, p.z + x * Math.sin(p.yaw));
    matrix.rotation.set(Math.atan(p.grade), -p.yaw - Math.atan((apex(track, d + 2) - x) / 2), 0, 'YXZ');
    matrix.updateMatrix();
    markers.setMatrixAt(i, matrix.matrix);
    const turn = Math.abs(track.sample(d + 20).curve);
    markers.setColorAt(i, new T.Color(turn > 0.026 ? 0xff4922 : turn > 0.014 ? 0xffc845 : 0x44ffe0));
  }
  scene.add(markers);
  return markers;
}

function tireMist(scene: T.Scene) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, '#eeeeff');
  g.addColorStop(0.45, '#d5daf594');
  g.addColorStop(1, '#d5daf500');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(c);
  let current = 0;
  const mist = Array.from({ length: 42 }, () => {
    const item = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false }));
    scene.add(item);
    item.visible = false;
    return { item, age: 1 };
  });
  return (cars: ReturnType<typeof createCar>[], drivers: Driver[], dt: number) => {
    drivers.forEach((d, i) => {
      if (!d.drift || d.finish || !dt) return;
      const puff = mist[current++ % mist.length];
      puff.age = 0;
      puff.item.position
        .set(current % 2 ? -0.72 : 0.72, 0.24, 1.45)
        .applyQuaternion(cars[i].root.quaternion)
        .add(cars[i].root.position);
    });
    for (const puff of mist) {
      if (puff.age >= 1) continue;
      puff.age += dt * 1.5;
      puff.item.visible = puff.age < 1;
      puff.item.position.y += dt * 0.86;
      puff.item.material.opacity = (1 - puff.age) * 0.42;
      puff.item.scale.setScalar(0.52 + 2.1 * puff.age);
    }
  };
}

export class RoadView {
  private budget?: FrameBudget;
  private cars;
  private scenery;
  private mist;
  private line;
  private ctx: CanvasRenderingContext2D;
  constructor(
    private stage: Stage,
    hud: HTMLCanvasElement,
    private track: Track,
    private mode: Mode,
    private drivers: Driver[],
    private quality: number,
    guide: boolean,
    private best?: number,
    detail?: Detail,
    adaptive = false,
  ) {
    stage.clear();
    if (adaptive) this.budget = new FrameBudget();
    this.ctx = hud.getContext('2d')!;
    const scene = stage.scene;
    this.scenery = createScenery(scene, track, detail);
    this.mist = tireMist(scene);
    this.cars = drivers.map((d) => {
      const car = createCar(d.setup.car, d.setup.paint, track.id, !!detail);
      scene.add(car.root);
      return car;
    });
    if (guide) this.line = racingLine(scene, track);
  }

  render(dt: number, time: number, cockpit: boolean[], touch: boolean) {
    const { scene, camera, renderer } = this.stage;
    const canvas = renderer.domElement;
    if (time > 0) this.budget?.sample(dt);
    const hudScale = this.stage.resize(this.quality, this.budget?.scale);
    const { width: w, height: h, clientWidth: vw, clientHeight: vh } = canvas;
    if (!vw || !vh) return;
    const ctx = this.ctx;
    const hudWidth = Math.floor(vw * hudScale),
      hudHeight = Math.floor(vh * hudScale);
    if (ctx.canvas.width !== hudWidth || ctx.canvas.height !== hudHeight) {
      ctx.canvas.width = hudWidth;
      ctx.canvas.height = hudHeight;
    }
    ctx.setTransform(hudWidth / vw, 0, 0, hudHeight / vh, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    const views = this.mode === 'duel' ? 2 : 1;
    this.scenery.update(
      this.drivers.slice(0, views).map((d) => d.distance),
      time,
    );
    this.drivers.forEach((d, i) => {
      const p = this.track.sample(d.distance);
      const { root, update } = this.cars[i];
      root.position.set(p.x + Math.cos(p.yaw) * d.offset, p.y + 0.023, p.z + Math.sin(p.yaw) * d.offset);
      root.rotation.set(Math.atan(p.grade), -p.yaw, 0, 'YXZ');
      root.rotateY(-d.yaw);
      root.rotateZ(d.steer * clamp(d.speed / 1600, 0, 0.024));
      update(d.speed, d.drift ? -d.steer : d.steer, d.brake, dt);
    });
    this.mist(this.cars, this.drivers, dt);
    renderer.setScissorTest(true);
    for (let i = 0; i < views; i++) {
      const driver = this.drivers[i],
        other = this.drivers[1 - i];
      const row = vh / views,
        y = Math.floor((h * (views - 1 - i)) / views),
        height = Math.floor((h * (views - i)) / views) - y;
      renderer.setViewport(0, y, w, height);
      renderer.setScissor(0, y, w, height);
      const fp = cockpit[i],
        d = driver.distance,
        p = this.track.sample(d);
      const behind = fp ? -0.12 : views === 2 ? 6.78 : 6.05;
      const back = this.track.sample(d - behind);
      const rot = p.yaw + driver.yaw * (fp ? 0.62 : 0.12);
      const offset = driver.offset + (fp ? 0.28 : 0);
      camera.position.set(
        p.x + Math.cos(p.yaw) * offset - Math.sin(rot) * behind,
        back.y + (fp ? 1.19 : 2.76) + driver.hit * 0.09 * Math.sin(time * 112),
        p.z + Math.sin(p.yaw) * offset + Math.cos(rot) * behind,
      );
      camera.aspect = w / height;
      camera.fov = clamp(
        51 +
          driver.speed * 0.17 +
          (fp ? 7 : 0) +
          Math.max(0, 1.35 - camera.aspect) * 32 -
          (camera.aspect > 2.25 ? 10 : 0),
        39,
        88,
      );
      camera.updateProjectionMatrix();
      const ahead = this.track.sample(d + (fp ? 12 : 10));
      const pitch = fp ? -0.043 : views === 2 ? -0.215 : -0.182;
      const look = rot + (ahead.yaw - p.yaw) * (fp ? 0.23 : 0.18);
      camera.rotation.set(Math.atan(p.grade) + pitch, -look, -driver.steer * driver.speed * 0.00045, 'YXZ');
      this.cars[i].root.visible = !fp;
      renderer.render(scene, camera);
      this.cars[i].root.visible = true;
      ctx.save();
      ctx.translate(0, row * i);
      ctx.beginPath();
      ctx.rect(0, 0, vw, row);
      ctx.clip();
      drawHud(ctx, vw, row, driver, other, this.track, this.mode, i, time, fp, touch, this.best);
      if (views === 2 && i === 0) {
        ctx.fillStyle = '#fd4f31';
        ctx.fillRect(0, row - 2, vw, 2);
      }
      ctx.restore();
    }
  }
  dispose() {
    this.line?.dispose();
    this.stage.clear();
    this.ctx.canvas.width = 1;
  }
}
