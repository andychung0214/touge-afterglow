import * as THREE from 'three';
import type { Track, TrackSample } from './track';
import type { Detail } from './detail';
import { detailRoad, detailWall } from './surfaces';
import {
  asphalt,
  atlas,
  flareTexture,
  hillside,
  masonry,
  randomStream,
  signs,
  seasons,
  skyDome,
  type Region,
} from './scenery-art';

type Point = [number, number, number];
type Tint = THREE.Color | [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
const uvAll: Region = [0, 0, 1, 1];
const white = new THREE.Color(0xffffff);

function tile([x, y, w, h]: Region, flip = false): Region {
  const l = (x + 2) / 2048,
    r = (x + w - 2) / 2048;
  return [flip ? r : l, 1 - (y + h - 2) / 2048, flip ? l : r, 1 - (y + 2) / 2048];
}

function point(p: TrackSample, offset: number, height = 0, forward = 0): Point {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw);
  return [p.x + offset * c + forward * s, p.y + height, p.z + offset * s - forward * c];
}

/** 同一路段、同一材質共用一次繪製，樹木和燈暈另以頂點著色器對準相機。 */
class Batch {
  positions: number[] = [];
  uv: number[] = [];
  colors: number[] = [];
  indices: number[] = [];
  corners: number[] = [];

  quad(a: Point, b: Point, c: Point, d: Point, tint: Tint, region: Region = uvAll) {
    const index = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    const [u, v, r, t] = region;
    this.uv.push(u, v, r, v, r, t, u, t);
    for (let i = 0; i < 4; i++) {
      const color = Array.isArray(tint) ? tint[i] : tint;
      this.colors.push(color.r, color.g, color.b);
    }
    this.indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
  }

  sprite(base: Point, width: number, height: number, tint: THREE.Color, region = uvAll) {
    const x = width / 2;
    this.quad(base, base, base, base, tint, region);
    this.corners.push(-x, 0, x, 0, x, height, -x, height);
  }

  addTo(group: THREE.Group, material: THREE.Material) {
    if (!this.indices.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    if (this.corners.length) {
      geo.setAttribute('corner', new THREE.Float32BufferAttribute(this.corners, 2));
      geo.boundingSphere!.radius += 26;
    }
    group.add(new THREE.Mesh(geo, material));
  }
}

function facingCamera(material: THREE.MeshBasicMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 corner;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed = position + vec3(viewMatrix[0][0],0.,viewMatrix[2][0]) * corner.x;
      transformed.y += corner.y;
    `,
      );
  };
  return material;
}

function wallHeight(track: Track, distance: number, side: number) {
  // 髮夾彎的內側為山壁，外側留出視野。在直線上則交錯出現。
  const bend = track.sample(distance + 30).yaw - track.sample(distance - 30).yaw;
  const bias = Math.sin(distance * 0.021 + track.id - 1.7) * 0.72;
  const value = side * (bend + bias);
  return THREE.MathUtils.smoothstep(value, 0.1, 0.64) * (3.7 + 1.1 * Math.sin(distance * 0.056));
}

function buildSection(track: Track, start: number, end: number, materials: Record<string, THREE.Material>) {
  const edge = track.width / 2;
  const { id, length } = track,
    style = seasons[id],
    night = style.night;
  const group = new THREE.Group();
  const batches: Record<string, Batch> = {};
  for (const key of Object.keys(materials)) batches[key] = new Batch();
  const { road, stone, slope, metal, plates, trees, light } = batches;
  const rng = randomStream(41 + id + start * 17);
  const ambient = new THREE.Color(style.tint);
  const grey = (v: number) => ambient.clone().multiplyScalar(v);
  const wallTint = grey(0.88),
    grove = new THREE.Color(style.leaf[0]).multiplyScalar(0.34);
  const warm = new THREE.Color(night ? 0xffb865 : 0xffdb85);
  const low = grey(0.15),
    mid = grey(0.39),
    high = grey(0.79),
    shine = grey(1.29);
  const orange = new THREE.Color(0xff802c);
  const signLight = night ? new THREE.Color(0xccd6ee) : white;
  const bankBase = new THREE.Color(0x7f8490);

  function panel(
    p: TrackSample,
    x: number,
    y: number,
    w: number,
    h: number,
    name: string,
    flip = false,
    tint = signLight,
  ) {
    const forward = name === 'banner' ? -0.046 : -0.19;
    plates.quad(
      point(p, x - w / 2, y, forward),
      point(p, x + w / 2, y, forward),
      point(p, x + w / 2, y + h, forward),
      point(p, x - w / 2, y + h, forward),
      tint,
      tile(signs[name], flip),
    );
  }
  function post(p: TrackSample, x: number, y: number, top: number, r: number) {
    metal.quad(
      point(p, x - r, y, -r),
      point(p, x + r, y, -r),
      point(p, x + r, top, -r),
      point(p, x - r, top, -r),
      [low, mid, high, mid],
    );
    const edgeX = x - Math.sign(x) * r;
    metal.quad(
      point(p, edgeX, y, -r),
      point(p, edgeX, y, r),
      point(p, edgeX, top, r),
      point(p, edgeX, top, -r),
      [mid, low, mid, shine],
    );
  }
  function lamp(p: TrackSample, d: number) {
    const side = id % 2 ? 1 : -1,
      pole = side * (edge + 0.42);
    post(p, pole, -0.14, 8.6, 0.104);
    panel(p, pole, 0.12, 0.22, 0.98, 'striped');
    const bar = side * (edge - 2.38);
    metal.quad(point(p, bar, 6.25), point(p, pole, 5.66), point(p, pole, 5.78), point(p, bar, 6.37), high);
    metal.quad(
      point(p, bar - 0.59, 6.21),
      point(p, bar + 0.59, 6.21),
      point(p, bar + 0.59, 6.37),
      point(p, bar - 0.59, 6.37),
      low,
    );
    metal.quad(
      point(p, bar - 0.49, 6.18, -0.13),
      point(p, bar + 0.49, 6.18, -0.13),
      point(p, bar + 0.49, 6.25, 0.14),
      point(p, bar - 0.49, 6.25, 0.14),
      night ? white : high,
    );
    if (night) light.sprite(point(p, bar, 4.23, -0.24), 4, 4, warm);
    metal.quad(
      point(p, pole - 0.89, 8.24),
      point(p, pole + 0.89, 8.24),
      point(p, pole + 0.89, 8.36),
      point(p, pole - 0.89, 8.36),
      low,
    );
    const next = track.sample(d + 36);
    for (const offset of [-0.71, 0.05, 0.73]) {
      const a = point(p, pole + offset, 8.42),
        b = point(next, pole + offset, 8.42);
      let prev = a;
      for (let step = 1; step <= 5; step++) {
        const t = step / 5;
        const to: Point = [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * 0.93,
          a[2] + (b[2] - a[2]) * t,
        ];
        metal.quad(prev, to, [to[0], to[1] + 0.035, to[2]], [prev[0], prev[1] + 0.035, prev[2]], low);
        prev = to;
      }
    }
  }
  function lampReach(d: number) {
    return 1 - Math.abs(((d + 54) % 36) - 18) / 18;
  }
  function roadLight(d: number, x: number) {
    const lane = id % 2 ? 0.49 : -0.49;
    const reach = lampReach(d);
    const patch = Math.sin(d / 4 + x * 1.8) + Math.sin(d * 1.49 + x * 2.4) + Math.sin(d / 13);
    const sun = 0.97 - THREE.MathUtils.smoothstep(patch, -0.5, 1.48) * 0.54;
    const shadow = 0.98 - Math.pow(Math.abs(x), 5) * 0.44;
    const lit = grey(shadow * (night ? 0.79 : sun));
    if (night) {
      const strength = (1.85 * reach ** 3) / (1 + 2 * (x - lane) ** 2);
      lit.add(warm.clone().multiplyScalar(strength));
    } else {
      lit.lerp(new THREE.Color(style.land), 1 - sun);
    }
    return lit;
  }
  const band = [-1, -0.86, -0.47, -0.035, 0.035, 0.47, 0.86, 1];
  function paint(d: number) {
    return band.map((x) => roadLight(d, x));
  }
  const redStrip = new THREE.Color(0xff7363).multiplyScalar(1.52);
  let last = paint(start);
  for (let d = start; d < end; d += 2) {
    const p = track.sample(d),
      q = track.sample(d + 2);
    const next = paint(d + 2);
    const red = d > 60 && d % 8 < 4 && Math.abs(track.sample(d + 24).curve) > 0.021;
    for (let i = 1; i < band.length; i++) {
      const l = band[i - 1],
        r = band[i];
      const tint: Tint = [last[i - 1], last[i], next[i], next[i - 1]];
      if (red && Math.abs(r + l) > 0.1 && r < 0.9 && l > -0.9) {
        for (let j = 0; j < 4; j++) tint[j] = tint[j].clone().multiply(redStrip);
      }
      road.quad(point(p, l * edge), point(p, r * edge), point(q, r * edge), point(q, l * edge), tint, [
        (l + 1) / 2,
        d / 12,
        (r + 1) / 2,
        (d + 2) / 12,
      ]);
    }
    last = next;
    if (
      d % 24 === 0 &&
      Math.abs(track.sample(d + 40).curve) > 0.018 &&
      Math.abs(track.sample(d + 16).curve) <= 0.012
    ) {
      for (let step = 0; step < 3; step++) {
        const a = track.sample(d + step * 2),
          b = track.sample(d + step * 2 + 2);
        const [u, v, r, t] = tile(signs['slow']);
        const vStep = (t - v) / 3;
        const x = -edge / 2;
        plates.quad(
          point(a, x - 1, 0.023),
          point(a, x + 1, 0.023),
          point(b, x + 1, 0.023),
          point(b, x - 1, 0.023),
          signLight,
          [u, v + step * vStep, r, v + (step + 1) * vStep],
        );
      }
    }
    if (d % 36 === 0) lamp(p, d);
    for (const side of [-1, 1]) {
      const rail = edge * side,
        wall = (edge + 1.02) * side;
      const h1 = wallHeight(track, d, side),
        h2 = wallHeight(track, d + 2, side);
      const embankment = (edge + 5.3) * side;
      metal.quad(
        point(p, rail),
        point(q, rail),
        point(q, wall + side * 0.54),
        point(p, wall + side * 0.54),
        [low, low, grove, grove],
      );
      if (h1 || h2) {
        stone.quad(
          point(p, wall),
          point(q, wall),
          point(q, wall + side * 0.54, h2),
          point(p, wall + side * 0.54, h1),
          [grey(0.45), grey(0.45), wallTint, wallTint],
          [d / 3, 0, (d + 2) / 3, (h1 + h2) / 6],
        );
        stone.uv[stone.uv.length - 3] = h2 / 3;
        stone.uv[stone.uv.length - 1] = h1 / 3;
        metal.quad(
          point(p, wall + side * 0.54, h1),
          point(q, wall + side * 0.54, h2),
          point(q, wall + side * 0.54, h2 + 0.14),
          point(p, wall + side * 0.54, h1 + 0.14),
          mid,
        );
      }
      const bank = (h: number) => (h > 0.1 ? h * 1.56 : -2.3);
      slope.quad(
        point(p, wall + side * 0.54, h1),
        point(q, wall + side * 0.54, h2),
        point(q, embankment, bank(h2)),
        point(p, embankment, bank(h1)),
        white,
        [d / 8, 0, (d + 2) / 8, 0.5],
      );
      slope.quad(
        point(p, embankment, bank(h1)),
        point(q, embankment, bank(h2)),
        point(q, embankment + 5.3 * side, -52),
        point(p, embankment + 5.3 * side, -52),
        [white, white, bankBase, bankBase],
        [d / 10, 0.5, (d + 2) / 10, 5.5],
      );
      if (d % 4 === 0) {
        const undergrowth = 4 + (Math.abs(d / 4) % 4);
        const top = h1 * 1.1 + 0.2 + 1.4 * Math.sin(d * 0.32);
        trees.sprite(
          point(p, embankment + 2.8 * side, top - 15),
          9.2,
          15,
          bankBase,
          tile([(undergrowth - 4) * 512, 512, 512, 512], side < 0),
        );
      }
      // 連續波形護欄與輪廓標。
      const x = rail + side * 0.08;
      const reflected = (at: number) => (night ? shine.clone().lerp(warm, lampReach(at) ** 3) : shine);
      const from = reflected(d),
        to = reflected(d + 2);
      metal.quad(point(p, x, 0.37), point(q, x, 0.37), point(q, x, 0.51), point(p, x, 0.51), [
        low,
        low,
        high,
        high,
      ]);
      metal.quad(point(p, x, 0.51), point(q, x, 0.51), point(q, x, 0.66), point(p, x, 0.66), [
        mid,
        mid,
        to,
        from,
      ]);
      metal.quad(point(p, x, 0.66), point(q, x, 0.66), point(q, x, 0.72), point(p, x, 0.72), [
        high,
        high,
        to,
        from,
      ]);
      metal.quad(
        point(p, x, 0.72),
        point(q, x, 0.72),
        point(q, x + side * 0.16, 0.72),
        point(p, x + side * 0.16, 0.72),
        [from, to, to, from],
      );
      if (d % 4 === 0) post(p, rail + side * 0.21, -0.08, 0.74, 0.077);
      if (d % 8 === 0) {
        post(p, rail + side * 0.15, 0.7, 1.1, 0.036);
        const mark = point(p, rail + side * 0.15, 1.01, -0.08);
        if (night)
          light.sprite([mark[0], mark[1] - 0.34, mark[2]], 0.82, 0.82, side === 1 ? orange : white);
        metal.quad(
          point(p, rail + side * 0.06, 0.98, -0.06),
          point(p, rail + side * 0.24, 0.98, -0.06),
          point(p, rail + side * 0.24, 1.12, -0.06),
          point(p, rail + side * 0.06, 1.12, -0.06),
          side === 1 ? orange : white,
        );
      }
      if (d % 8 === 4 && p.curve * side < -0.012) {
        post(p, rail + 0.32 * side, 0.5, 2.06, 0.037);
        panel(p, rail + 0.24 * side, 1.14, 0.94, 0.94, 'curve', side === 1, white);
      }
      // 谷側留空，山側以不同高度混植杉木與闊葉樹。
      const valley = h1 < 0.2 && (d < 85 || Math.sin(d * 0.027) < 0.55);
      if (!valley || rng() < 0.13) {
        const index = (rng() < (id === 1 || id === 3 ? 0.23 : 0.68) ? 0 : 4) + ((rng() * 4) | 0);
        const height = 8 + rng() * 12;
        const width = (index < 4 ? 0.48 : 0.79) * height;
        const offset = (edge + 2.8 + rng() * 3.5) * side;
        const base = point(p, offset, valley ? -height * 0.79 : h1 - 1.53, rng() * 2);
        trees.sprite(
          base,
          Math.min(width, 10.5, (Math.abs(offset) - edge - 0.4) * 2),
          height,
          white.clone().multiplyScalar(0.6 + 0.64 * rng()),
          tile([(index % 4) * 512, index < 4 ? 0 : 512, 512, 512], rng() < 0.5),
        );
      }
      if (h1 > 0.1 && d % 4 === 0) {
        const brush = 4 + ((rng() * 4) | 0);
        trees.sprite(
          point(p, wall + side * 1.19, h1 - 1.1),
          3.75,
          3.6,
          white,
          tile([(brush - 4) * 512, 512, 512, 512]),
        );
      }
    }
    if (d % 600 === 28 && d < length - 100) {
      const x = -edge - 0.38;
      post(p, x, 0.16, 7.13, 0.127);
      metal.quad(point(p, x, 5.6), point(p, 0.4, 5.6), point(p, 0.4, 5.78), point(p, x, 5.78), mid);
      panel(p, -edge * 0.48, 4.82, 5.02, 2.1, 'pass');
    } else if (d % 148 === 18) {
      const x = -edge - 0.27;
      post(p, x, 0.2, 2.44, 0.044);
      panel(p, x, 1.72, 0.85, 0.85, d % 444 === 18 ? 'shield' : d % 444 === 166 ? 'limit' : 'caution');
    }
    if (d % 834 === 62 && wallHeight(track, d, 1) < 0.1) {
      const x = edge + 1.25;
      metal.quad(
        point(p, edge, 0, -1.3),
        point(p, edge + 2.45, 0, -1.3),
        point(p, edge + 2.45, 0, 1.3),
        point(p, edge, 0, 1.3),
        mid,
      );
      panel(p, x, 0, 1.33, 2.04, 'lights', false, white);
      const red = new THREE.Color(0x991d22);
      metal.quad(
        point(p, x - 0.665, 0, -0.19),
        point(p, x - 0.665, 0, 0.67),
        point(p, x - 0.665, 2.04, 0.67),
        point(p, x - 0.665, 2.04, -0.19),
        red,
      );
      metal.quad(
        point(p, x - 0.665, 2.04, -0.19),
        point(p, x + 0.665, 2.04, -0.19),
        point(p, x + 0.665, 2.04, 0.67),
        point(p, x - 0.665, 2.04, 0.67),
        red,
      );
    }
    if (((d < 20 && d >= -10) || (d >= length - 38 && d <= length + 12)) && d % 8 === 6) {
      for (const side of [-1, 1]) {
        const x = (edge + 0.14) * side;
        post(p, x, 0.2, 3.52, 0.027);
        panel(p, x - side * 0.3, 1.1, 0.6, 2.4, 'banner');
      }
    }
    if (d === 2 || d === length) {
      const nextP = track.sample(d + 1.24);
      plates.quad(
        point(p, -edge, 0.022),
        point(p, edge, 0.022),
        point(nextP, edge, 0.022),
        point(nextP, -edge, 0.022),
        signLight,
        tile(signs['check']),
      );
    }
    if (d === length) {
      for (const side of [-1, 1]) post(p, side * edge, 0, 6.25, 0.16);
      panel(p, 0, 4.23, edge * 2.1, 2.11, 'finish', false, white);
    }
  }
  for (const key of Object.keys(materials)) batches[key].addTo(group, materials[key]);
  return group;
}

export function createScenery(scene: THREE.Scene, track: Track, detail?: Detail) {
  const { id } = track;
  const style = seasons[id];
  const mist = detail ? ['#435277', '#74878e', '#364b77', '#a66b54', '#385872', '#6183a2'][id] : style.mist;
  scene.fog = new THREE.Fog(mist, 46, style.night ? 316 : 380);
  const hemi = new THREE.HemisphereLight(style.fill, 0x858292, style.night ? 1.8 : 2.2);
  const sun = new THREE.DirectionalLight(style.key, style.night ? 1.51 : 1.95);
  sun.position.set(22, 36, -27);
  scene.add(hemi, sun, skyDome(id, track.sample(0).yaw, detail?.sky));

  const artwork = atlas(id, detail?.forest);
  const foliageTint = detail ? [0x7c88bb, 0xffe4b3, 0x435586, 0xffbc84, 0x486779, 0xfffaec][id] : 0xffffff;
  const shared = { vertexColors: true, side: THREE.DoubleSide } as const;
  const materials = {
    metal: new THREE.MeshBasicMaterial(shared),
    road: new THREE.MeshBasicMaterial({
      ...shared,
      map: detail ? detailRoad(id, detail.asphalt) : asphalt(id),
    }),
    stone: new THREE.MeshBasicMaterial({
      ...shared,
      map: detail ? detailWall(id, detail.concrete) : masonry(id),
    }),
    slope: new THREE.MeshBasicMaterial({ ...shared, map: hillside(id) }),
    plates: new THREE.MeshBasicMaterial({ ...shared, map: artwork, alphaTest: 0.37 }),
    trees: facingCamera(
      new THREE.MeshBasicMaterial({
        ...shared,
        map: artwork,
        color: foliageTint,
        // 擷取實心的葉叢，避免逆光時樹冠周圍浮現一圈灰白色。
        alphaTest: detail ? 0.76 : 0.43,
      }),
    ),
    light: facingCamera(
      new THREE.MeshBasicMaterial({
        ...shared,
        map: flareTexture(),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
        forceSinglePass: true,
      }),
    ),
  };
  const sections: { group: THREE.Group; center: TrackSample; distance: number }[] = [];
  for (let start = -48; start < track.length + 100; start += 160) {
    const group = buildSection(track, start, start + 160, materials);
    const distance = start + 80;
    sections.push({ group, center: track.sample(distance), distance });
    scene.add(group);
  }
  function update(distances: number[], _timeSeconds: number) {
    const cameras = distances.map((d) => track.sample(d));
    for (const { group, center, distance } of sections) {
      group.visible = cameras.some(
        (p, i) =>
          Math.abs(distance - distances[i]) < 490 ||
          (Math.abs(distance - distances[i]) < 920 &&
            (p.x - center.x) ** 2 + (p.z - center.z) ** 2 < 360 ** 2),
      );
    }
  }
  update([0], 0);
  return { update };
}
