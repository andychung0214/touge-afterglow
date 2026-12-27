import * as THREE from 'three';

export const seasons = [
  // 榛名山、赤城山、妙義山、伊呂波坂、碓氷峠、八方原
  {
    night: true,
    top: '#09143c',
    sky: '#365fba',
    cloud: '#454d9e',
    light: '#ff8a81',
    horizon: '#ffc392',
    mist: '#957fa1',
    land: '#132644',
    leaf: ['#203769', '#172a4b', '#3c4575', '#313b5f'],
    tint: 0x8394ba,
    fill: 0xacbdff,
    key: 0xffbb9e,
  },
  {
    night: false,
    top: '#3367b2',
    sky: '#80b8df',
    cloud: '#e2ecff',
    light: '#fff6d7',
    horizon: '#ffe2b8',
    mist: '#bec3c0',
    land: '#565349',
    leaf: ['#b03e1c', '#ff9435', '#ee521d', '#ce9b28'],
    tint: 0xffebcb,
    fill: 0xe8f1ff,
    key: 0xffd7a1,
  },
  {
    night: true,
    top: '#00071b',
    sky: '#123065',
    cloud: '#1c3360',
    light: '#5572a6',
    horizon: '#7d8cc6',
    mist: '#3b5484',
    land: '#081629',
    leaf: ['#113051', '#152a45', '#15345b', '#173e58'],
    tint: 0x6f89af,
    fill: 0x8fb0ff,
    key: 0xc3dbff,
  },
  {
    night: false,
    top: '#654b88',
    sky: '#cd7689',
    cloud: '#9c607e',
    light: '#ffd48e',
    horizon: '#ffe397',
    mist: '#de9a7c',
    land: '#543343',
    leaf: ['#b55722', '#923338', '#b65a33', '#d89331'],
    tint: 0xe4beb5,
    fill: 0xffd1d6,
    key: 0xffb366,
  },
  {
    night: true,
    top: '#030e22',
    sky: '#08445a',
    cloud: '#17445f',
    light: '#51939c',
    horizon: '#a1cdc9',
    mist: '#447380',
    land: '#092032',
    leaf: ['#12394a', '#113945', '#204443', '#213c57'],
    tint: 0x829aa6,
    fill: 0x8cbcdb,
    key: 0xd9eaff,
  },
  {
    night: false,
    top: '#244782',
    sky: '#7bbbe3',
    cloud: '#f1f5ff',
    light: '#fff9d8',
    horizon: '#ffedc6',
    mist: '#b1c5d4',
    land: '#32455e',
    leaf: ['#456332', '#6b9340', '#84a43e', '#295342'],
    tint: 0xe0e7ec,
    fill: 0xd7edff,
    key: 0xffefc6,
  },
];

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

type Pen = CanvasRenderingContext2D;

function pen(w: number, h: number) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  return surface.getContext('2d')!;
}

function map(ctx: Pen, wrap = true) {
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (wrap) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function glow(c: Pen, x: number, y: number, radius: number, color: string, opacity = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.globalAlpha = opacity;
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  c.globalAlpha = 1;
}

/** 兩側鏡像接成環景。保留頂端與底端的色階，避免仰視和下坡時露出邊緣。 */
function valley(c: Pen, id: number, image: HTMLImageElement) {
  const { width, height } = c.canvas;
  const tileWidth = width / 2;
  const y = [108, 130, 114, 132, 102, 96][id];
  const h = Math.round(tileWidth / 3);
  const offset = [1010, 380, 616, 1420, 1380, 1190][id];
  const s = seasons[id];
  c.fillStyle = s.land;
  c.fillRect(0, 0, width, height);
  for (let i = -1; i <= 1; i++) {
    c.save();
    c.translate(offset + i * tileWidth + (i ? tileWidth : 0), y);
    c.scale(i ? -1 : 1, 1);
    c.drawImage(image, 0, 0, tileWidth, h);
    c.restore();
  }
  const zenith = c.createLinearGradient(0, 0, 0, y + 160);
  zenith.addColorStop(0, s.top);
  zenith.addColorStop(y / (y + 160), s.top);
  zenith.addColorStop(1, s.top + '00');
  c.fillStyle = zenith;
  c.fillRect(0, 0, width, y + 161);
  const base = c.createLinearGradient(0, y + h - 112, 0, y + h);
  base.addColorStop(0, s.land + '00');
  base.addColorStop(1, s.land);
  c.fillStyle = base;
  c.fillRect(0, y + h - 112, width, 113);
  if (id === 3 || id === 4) {
    c.fillStyle = id === 3 ? '#f772401c' : '#03515350';
    c.fillRect(0, 0, width, height);
  }
}

export function skyDome(id: number, heading: number, image?: HTMLImageElement) {
  const c = pen(4096, 1024);
  if (image) valley(c, id, image);
  else paintedSky(c, id);
  return projectSky(c, heading);
}

function paintedSky(c: Pen, id: number) {
  const s = seasons[id],
    rng = randomStream(id + 10);
  const { width: w, height: h } = c.canvas;
  const zenith = c.createLinearGradient(0, 0, 0, h);
  for (const [p, shade] of [
    [0, s.top],
    [0.14, s.top],
    [0.38, s.sky],
    [0.475, s.light],
    [0.53, s.horizon],
    [0.67, s.mist],
    [1, s.land],
  ] as const) {
    zenith.addColorStop(p, shade);
  }
  c.fillStyle = zenith;
  c.fillRect(0, 0, w, h);
  const sunX = w * 0.5 + 149;
  const sunY = [397, 272, 349, 423, 370, 224][id];
  if (s.night) {
    for (let i = 0; i < 2200; i++) {
      const y = rng() * 390;
      c.fillStyle = '#fff';
      c.globalAlpha = rng() * (1 - y / 450);
      const size = rng() * 1.45 + 0.3;
      c.fillRect(rng() * w, y, size, size);
    }
    c.globalAlpha = 1;
  }
  const disc = id === 0 ? '#ffe2b4' : '#fffdec';
  glow(c, sunX, sunY, 440, s.horizon, 0.28);
  glow(c, sunX, sunY, 100, disc, 0.6);
  c.fillStyle = disc;
  c.beginPath();
  c.arc(sunX, sunY, s.night ? 16 : 27, 0, Math.PI * 2);
  c.fill();
  // 雲帶隨高度拉開層次，讓山稜附近保有夕光。
  for (let i = 0; i < 135; i++) {
    const x = rng() * w,
      y = 130 + rng() * 344;
    const size = (0.45 + rng()) * (485 - y) * 0.62;
    const thick = Math.min(58, 4 + size * 0.23);
    c.globalAlpha = 0.17 + rng() * 0.45;
    for (const offset of [0, x < w / 2 ? w : -w]) {
      if (x + offset < -size || x + offset > w + size) continue;
      c.save();
      c.translate(x + offset, y);
      c.rotate(-0.045);
      const edge = c.createLinearGradient(0, -thick, 0, 3);
      edge.addColorStop(0, s.cloud + '00');
      edge.addColorStop(0.65, s.cloud);
      edge.addColorStop(0.96, y > 310 ? s.light : s.cloud);
      edge.addColorStop(1, s.light + '00');
      c.fillStyle = edge;
      c.beginPath();
      c.moveTo(-size, 0);
      for (let j = -1; j <= 1; j += 0.045) {
        const a = 1 - j * j;
        c.lineTo(size * j, -thick * a * (0.55 + 0.16 * Math.sin(j * 16) + 0.36 * rng()));
      }
      c.lineTo(size, 0);
      c.quadraticCurveTo(0, 6, -size, 0);
      c.fill();
      c.restore();
    }
  }
  c.globalAlpha = 1;
  // 各山層在全景圖兩端以相同高度銜接。
  for (let layer = 0; layer < 6; layer++) {
    const line = new Float32Array(w + 1);
    for (let step = 512; step > 1; step /= 2) {
      for (let i = step / 2; i < w; i += step) {
        line[i] = (line[i - step / 2] + line[i + step / 2]) * 0.5 + (rng() - 0.5) * Math.pow(step, 0.73);
      }
    }
    const color = new THREE.Color(s.mist).lerp(new THREE.Color(s.land), 0.35 + layer * 0.13);
    const ridge = c.createLinearGradient(0, 410 + layer * 27, 0, 585 + layer * 29);
    ridge.addColorStop(0, color.getStyle());
    ridge.addColorStop(1, layer === 5 ? s.land : s.mist);
    c.fillStyle = ridge;
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= w; i++) {
      const y =
        461 +
        layer * 32 +
        line[i] +
        Math.sin(((i / w) * 6 + layer * 0.3) * Math.PI * 2) * 31 +
        rng() * (2 + layer * 0.7);
      c.lineTo(i, y);
      line[i] = y;
    }
    c.lineTo(w, h);
    c.fill();
    if (s.night && layer > 1 && layer < 5) {
      for (let j = 0; j < 92; j++) {
        const x = (rng() * w) | 0,
          y = line[x] + 21 + 66 * rng();
        glow(c, x, y, 31, '#ffb165', 0.17);
        for (let k = 0; k < 50; k++) {
          const px = ((x + rng() * 75 - 37 + w) % w) | 0;
          const py = y + rng() * 26 - 13;
          if (py < line[px] + 4) continue;
          c.fillStyle = rng() < 0.85 ? '#ffce81' : '#d0ffff';
          c.globalAlpha = rng();
          c.fillRect(px, py, rng() * 2 + 0.4, 1.25);
        }
        c.globalAlpha = 1;
      }
    }
  }
}

function projectSky(c: Pen, heading: number) {
  const panorama = map(c);
  panorama.wrapT = THREE.ClampToEdgeWrapping;
  // 方位角跨過 ±π 時的導數不連續，固定採樣層級以免接縫閃爍。
  panorama.generateMipmaps = false;
  panorama.minFilter = THREE.LinearFilter;
  panorama.anisotropy = 1;
  // 取景只使用相機旋轉，分割畫面時兩個駕駛均可獨立觀看天際線。
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { panorama: { value: panorama }, heading: { value: heading } },
      vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
      fragmentShader: `
      uniform sampler2D panorama;
      uniform float heading;
      varying vec3 direction;
      void main() {
        vec3 r = normalize(direction);
        float x = .5 + (atan(r.x, -r.z) - heading) * .15915494;
        gl_FragColor = texture2D(panorama, vec2(x, clamp(.5 + asin(r.y) * .63661977, .001, .999)));
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 500;
  sky.material.addEventListener('dispose', () => panorama.dispose());
  return sky;
}

function grain(c: Pen, weight: number, seed: number) {
  const { width, height } = c.canvas,
    rng = randomStream(seed);
  const pixels = c.getImageData(0, 0, width, height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() + rng() - 1) * weight;
    data[i] += n;
    data[i + 1] += n;
    data[i + 2] += n;
  }
  c.putImageData(pixels, 0, 0);
}

export function asphalt(id: number) {
  const w = 1024,
    c = pen(w, w),
    rng = randomStream(90 + id);
  const gradient = c.createLinearGradient(0, 0, w, 0);
  for (const [u, b] of [
    [0, 52],
    [0.07, 81],
    [0.12, 110],
    [0.16, 88],
    [0.25, 113],
    [0.34, 87],
    [0.42, 103],
    [0.5, 111],
    [0.58, 104],
    [0.66, 90],
    [0.74, 113],
    [0.84, 86],
    [0.88, 110],
    [0.93, 83],
    [1, 52],
  ]) {
    gradient.addColorStop(u, 'rgb(' + [b - 4, b, b + 7].join(',') + ')');
  }
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, w);
  for (let i = 0; i < 7600; i++) {
    const x = rng() * w,
      y = rng() * w,
      len = rng() * 87;
    c.fillStyle = rng() > 0.5 ? '#fffded10' : '#1717221b';
    c.fillRect(x, y, rng() * 3 + 0.4, len);
    if (y + len > w) c.fillRect(x, y - w, 2, len);
  }
  for (let i = 0; i < 16; i++) {
    let x = rng() * w,
      y = 100 + rng() * 650;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 28; k++) {
      x += rng() * 22 - 9;
      y += rng() * 13 - 2;
      c.lineTo(x, y);
    }
    c.strokeStyle = '#19181d70';
    c.lineWidth = 0.9 + rng() * 2;
    c.stroke();
  }
  // 路緣、排水溝與反光標線。
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.fillStyle = '#85898c';
    c.fillRect(0, 0, 34, w);
    c.fillStyle = '#353842';
    c.fillRect(33, 0, 2, w);
    for (let j = 0; j < w; j += 128) c.fillRect(0, j, 34, 2);
    for (let j = 25; j < 110; j += 5) c.fillRect(3, j, 27, 3);
    c.fillStyle = '#f2efe5';
    c.fillRect(57, 0, 15, w);
    c.restore();
  }
  c.fillStyle = '#ffad45';
  c.fillRect(504, 0, 16, w);
  c.fillStyle = '#fff7a0';
  c.fillRect(507, 120, 10, 11);
  c.fillStyle = '#a16132';
  c.fillRect(507, 131, 10, 5);
  grain(c, 56, 74);
  const texture = map(c);
  texture.anisotropy = 8;
  return texture;
}

export function masonry(id: number) {
  const c = pen(512, 512),
    rng = randomStream(22);
  c.fillStyle = '#50535a';
  c.fillRect(0, 0, 512, 512);
  c.translate(256, 256);
  c.rotate(Math.PI / 4);
  c.scale(Math.SQRT1_2, Math.SQRT1_2);
  for (let i = -512; i <= 512; i += 128) {
    for (let j = -512; j <= 512; j += 128) {
      const v = 105 + rng() * 33;
      c.fillStyle = '#9c9a90';
      c.fillRect(i + 1, j + 1, 122, 122);
      c.fillStyle = 'rgb(' + [v, v + 1, v - 4].join(',') + ')';
      c.fillRect(i + 5, j + 5, 118, 118);
      c.fillStyle = '#34363b';
      c.beginPath();
      c.arc(i + 64, j + 64, 6, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.resetTransform();
  for (let j = 0; j < 180; j++) {
    c.fillStyle = rng() < 0.5 ? '#373b3640' : '#7d815830';
    c.fillRect(rng() * 512, rng() * 440, 4 + rng() * 19, rng() * 80);
  }
  grain(c, 59, 28 + id);
  return map(c);
}

/** 以粗碎石與低矮灌木填滿護欄外側的陡坡。 */
export function hillside(id: number) {
  const c = pen(512, 512),
    rng = randomStream(340);
  const { land, leaf } = seasons[id];
  const soil = new THREE.Color(land);
  c.fillStyle = soil.getStyle();
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1700; i++) {
    const x = rng() * 512,
      y = rng() * 512,
      r = 2 + rng() * 17;
    const shade = new THREE.Color(leaf[i % 4]).lerp(soil, 0.6 + rng() * 0.4);
    c.fillStyle = shade.multiplyScalar(0.34 + rng() * 0.64).getStyle();
    c.beginPath();
    for (let j = 0; j < 10; j++) {
      const angle = j * Math.PI * 0.2;
      c.lineTo(x + Math.cos(angle) * r * (0.5 + rng()), y + Math.sin(angle) * r * (0.5 + rng()));
    }
    c.fill();
  }
  grain(c, 22, 441);
  return map(c);
}

export function flareTexture() {
  const c = pen(128, 128);
  glow(c, 64, 64, 64, '#ffffff', 0.23);
  glow(c, 64, 64, 32, '#ffffff', 0.29);
  glow(c, 64, 64, 12, '#ffffff', 0.98);
  c.scale(1, 0.04);
  glow(c, 64, 1600, 63, '#ffffff', 0.31);
  return map(c, false);
}

function tree(c: Pen, index: number, leaf: string, night: boolean) {
  const rng = randomStream(4020 + index),
    pine = index < 4;
  const tone = new THREE.Color(leaf);
  const shades = [0.22, 0.42, 0.7, 0.94, 1.24, 1.72].map((v) => tone.clone().multiplyScalar(v).getStyle());
  const twig = night ? '#111828' : '#392a24';
  c.fillStyle = twig;
  c.beginPath();
  c.moveTo(237, 511);
  c.lineTo(253, 43);
  c.lineTo(276, 511);
  c.fill();
  function branch(x: number, y: number, cx: number, cy: number, thickness: number) {
    c.strokeStyle = twig;
    c.lineWidth = thickness;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(cx, cy);
    c.stroke();
  }
  function cluster(x: number, y: number, w: number, h: number, bright: number) {
    // 深處成片，朝光的枝梢則畫出細碎葉緣。
    for (let j = 0; j < 3; j++) {
      c.fillStyle = shades[bright + j];
      c.beginPath();
      for (let i = 0; i < 38; i++) {
        const a = rng() * 6.28,
          r = Math.sqrt(rng());
        const px = x + Math.sin(a) * w * r;
        const py = y + Math.cos(a) * h * r - j * 0.24 * h - 0.14 * (px - x);
        const size = (rng() * 11 + 4) / (j + 1);
        c.moveTo(px, py);
        c.ellipse(px, py, size * 1.3, size * 0.68, rng() * 2 - 1, 0, Math.PI * 2);
      }
      c.fill();
    }
  }
  if (pine) {
    for (let i = 0; i < 38; i++) {
      const y = 372 - i * 9.35,
        direction = i % 2 ? -1 : 1;
      const w = (0.36 + rng() * 0.21) * y,
        droop = w * 0.3;
      branch(256, y - droop, 256 + direction * w, y + 9, 5);
      for (let j = 0; j < 4; j++) {
        cluster(
          256 + (direction * w * j) / 3,
          y - droop * (1 - j / 3) + j * 4,
          w * 0.21,
          9 + rng() * 11,
          direction > 0 ? 1 : 0,
        );
      }
    }
  } else {
    for (let i = 0; i < 20; i++) {
      const x = 85 + rng() * 340;
      const y = 89 + rng() * 165 + Math.abs(256 - x) * 0.35;
      branch(256, 410, (x + 256) / 2, y + 103, 11);
      branch((x + 256) / 2, y + 103, x, y, 5);
    }
    for (let j = 0; j < 78; j++) {
      const a = rng() * 6.28,
        r = Math.sqrt(rng()),
        x = 256 + Math.sin(a) * r * 200;
      const y = 197 + Math.cos(a) * r * 128;
      cluster(
        x,
        y,
        26 + rng() * 24,
        23 + rng() * 18,
        Math.min(3, Math.floor((350 - y + x * 0.2) / 114 + rng())),
      );
    }
  }
}

export type Region = [number, number, number, number];
export const signs: Record<string, Region> = {
  pass: [0, 1024, 768, 320],
  finish: [800, 1024, 1024, 208],
  curve: [0, 1376, 256, 256],
  limit: [272, 1376, 256, 256],
  caution: [544, 1376, 256, 256],
  shield: [816, 1376, 256, 256],
  striped: [1088, 1376, 256, 256],
  banner: [1376, 1376, 160, 640],
  lights: [1568, 1376, 352, 512],
  check: [0, 1664, 1024, 128],
  slow: [1120, 1664, 172, 360],
};

/** 以同一張樹木圖集配合賽道色溫，重用原本的樹木批次及透明邊界。 */
function foliage(c: Pen, image: HTMLImageElement, id: number, index: number) {
  const autumn = id === 1 || id === 3;
  const slot = index < 4 ? index % 2 : autumn && index !== 5 ? 3 : 2;
  const w = image.naturalWidth / 2;
  const margin = [0.19, 0.07, 0, 0][slot] * w;
  c.drawImage(image, (slot % 2) * w + margin, slot >= 2 ? w : 0, w - margin * 2, w, 5, 5, 502, 502);
  c.globalCompositeOperation = 'source-atop';
  const shade = c.createLinearGradient(0, 0, 0, 512);
  const color = seasons[id].land;
  shade.addColorStop(0, color + (seasons[id].night ? '48' : '09'));
  shade.addColorStop(0.78, color + (seasons[id].night ? 'af' : '69'));
  shade.addColorStop(1, '#101424c9');
  c.fillStyle = shade;
  c.fillRect(0, 0, 512, 512);
}

export function atlas(id: number, forest?: HTMLImageElement) {
  const c = pen(2048, 2048),
    s = seasons[id];
  for (let i = 0; i < 8; i++) {
    c.save();
    c.translate((i % 4) * 512, i >= 4 ? 512 : 0);
    c.beginPath();
    c.rect(4, 4, 504, 504);
    c.clip();
    if (forest) foliage(c, forest, id, i);
    else tree(c, i, s.leaf[i % 4], s.night);
    c.restore();
  }
  const plate = (name: string, bg: string, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = signs[name];
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    draw(w, h);
    c.restore();
  };
  function text(label: string, x: number, y: number, px: number) {
    c.font = 'bold ' + px + 'px Arial,"Yu Gothic","Microsoft JhengHei",sans-serif';
    c.fillText(label, x, y);
  }
  const names = ['榛名山', '赤城山', '妙義山', 'いろは坂', '碓氷峠', '八方ヶ原'];
  const labels = ['Mt. Haruna', 'Mt. Akagi', 'Mt. Myogi', 'Irohazaka', 'Usui Pass', 'Happogahara'];
  const routes = ['33', '4', '196', '120', '18', '56'];
  plate('pass', '#12429b', (w, h) => {
    c.strokeRect(10, 10, w - 20, h - 20);
    text('↑', 103, 140, 181);
    text(names[id], 450, 112, 107);
    text(labels[id], 450, 236, 57);
  });
  plate('finish', '#15223c', (w, h) => {
    c.fillStyle = '#ff4c27';
    c.fillRect(0, h - 13, w, 13);
    c.fillStyle = '#fff';
    text('F I N I S H', w / 2, 107, 136);
    for (let i = 0; i < 4; i++) {
      for (const x of [0, w - 146]) c.fillRect(x + (i % 2) * 49, i * 49, 49, 49);
    }
  });
  plate('curve', '#fff8db', () => {
    c.strokeStyle = '#ff3518';
    c.lineWidth = 94;
    c.beginPath();
    c.moveTo(70, -13);
    c.lineTo(190, 128);
    c.lineTo(70, 269);
    c.stroke();
  });
  plate('limit', 'transparent', () => {
    c.lineWidth = 26;
    c.strokeStyle = '#eb241d';
    c.beginPath();
    c.arc(128, 128, 109, 0, 6.29);
    c.fill();
    c.stroke();
    c.fillStyle = '#102e76';
    text('40', 128, 134, 134);
  });
  plate('caution', 'transparent', () => {
    c.save();
    c.translate(128, 128);
    c.rotate(Math.PI / 4);
    c.fillStyle = '#ffb72e';
    c.strokeStyle = '#1a1720';
    c.fillRect(-88, -88, 176, 176);
    c.strokeRect(-82, -82, 164, 164);
    c.restore();
    c.fillStyle = '#171721';
    text('!', 128, 140, 159);
  });
  plate('shield', 'transparent', () => {
    c.fillStyle = '#164cac';
    c.beginPath();
    for (let i = 0; i < 6; i++)
      c.lineTo(128 + Math.cos((i * Math.PI) / 3) * 123, 128 + Math.sin((i * Math.PI) / 3) * 123);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#fff';
    text(routes[id], 128, 117, routes[id].length === 3 ? 89 : 106);
    text('ROUTE', 128, 192, 27);
  });
  plate('striped', '#ffc240', () => {
    c.fillStyle = '#1a1920';
    c.rotate(-Math.PI / 4);
    for (let j = 0; j < 6; j++) c.fillRect(-210, j * 79, 420, 40);
  });
  plate('banner', '#eb4326', () => {
    c.translate(81, 320);
    c.rotate(-Math.PI / 2);
    text('AFTERGLOW', 0, 0, 92);
  });
  plate('lights', '#df331e', (w) => {
    const rng = randomStream(24);
    c.fillStyle = '#fff9e2';
    c.fillRect(15, 22, w - 30, 224);
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 10; k++) {
        c.fillStyle = ['#5171b2', '#ec4231', '#6e9e50', '#f9cb44'][(rng() * 4) | 0];
        c.fillRect(23 + k * 31, 36 + j * 71, 22, 41);
      }
      c.fillStyle = '#332a32';
      c.fillRect(17, 81 + j * 71, w - 34, 11);
    }
    c.fillStyle = '#292b37';
    c.fillRect(226, 268, 99, 117);
    c.fillRect(41, 417, 271, 59);
    c.fillStyle = '#fff';
    text('飲料', 111, 331, 63);
  });
  plate('check', '#22222e', () => {
    for (let i = 0; i < 16; i++) c.fillRect(i * 64, (i % 2) * 64, 64, 64);
  });
  plate('slow', 'transparent', () => {
    c.fillStyle = '#ffb449';
    text('減', 86, 85, 147);
    text('速', 86, 269, 147);
  });
  return map(c, false);
}
