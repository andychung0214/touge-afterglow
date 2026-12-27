import * as THREE from 'three';
import { randomStream } from './scenery-art';

type Context = CanvasRenderingContext2D;

function scan(source: HTMLImageElement, size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.drawImage(source, 0, 0, size, size);
  return ctx;
}

function texture(ctx: Context, anisotropy: number) {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

// 漆面仍可見底下的瀝青顆粒，兩側以零星缺口呈現磨耗。
function paintStripe(ctx: Context, x: number, width: number, paint: string, rng: () => number) {
  ctx.fillStyle = paint;
  ctx.fillRect(x, 0, width, 1024);
  ctx.beginPath();
  for (let i = 0; i < 365; i++) {
    const edge = i % 2 ? x : x + width - 1;
    ctx.rect(edge + rng() * 3 - 1.5, rng() * 1024, rng() * 2 + 0.4, rng() * 6 + 0.4);
  }
  ctx.fillStyle = '#24282f80';
  ctx.fill();
  ctx.fillStyle = '#473f3340';
  ctx.fillRect(x + width, 0, 1.5, 1024);
}

function gutter(ctx: Context, autumn: boolean, rng: () => number) {
  const shade = ctx.createLinearGradient(0, 0, 44, 0);
  shade.addColorStop(0, '#383b3db0');
  shade.addColorStop(0.12, '#beb9abad');
  shade.addColorStop(0.79, '#938e819c');
  shade.addColorStop(0.83, '#e1dac5a0');
  shade.addColorStop(0.86, '#111218d2');
  shade.addColorStop(1, '#22222500');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 44, 1024);
  for (let y = 0; y < 1024; y += 128) {
    ctx.fillStyle = '#13151cbc';
    ctx.fillRect(0, y, 38, 2);
    ctx.fillStyle = '#e6decb75';
    ctx.fillRect(1, y + 2, 35, 1);
  }
  // 鑄鐵格柵及小片落葉。
  const top = Math.floor(rng() * 7) * 128 + 2;
  ctx.fillStyle = '#33373a';
  ctx.fillRect(1, top, 36, 126);
  for (let y = top + 3; y < top + 123; y += 6) {
    ctx.fillStyle = '#11151c';
    ctx.fillRect(3, y, 32, 5);
    ctx.fillStyle = '#868786';
    ctx.fillRect(3, y + 4, 32, 1);
  }
  ctx.fillStyle = '#626361';
  for (const x of [2, 18, 34]) ctx.fillRect(x, top + 2, 1.5, 122);
  const leaves = autumn ? ['#c47725c0', '#c7a343be', '#913b1ac0'] : ['#846a3c90', '#564631ad'];
  for (let i = 0; i < (autumn ? 76 : 27); i++) {
    ctx.fillStyle = leaves[i % leaves.length];
    ctx.beginPath();
    ctx.ellipse(32 + rng() ** 3 * 61, rng() * 1024, rng() * 3.7 + 1, 1.7, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 在載入時一次合成完整的 12 公尺路面，賽車行駛中只需原本的貼圖取樣。 */
export function detailRoad(id: number, source: HTMLImageElement): THREE.CanvasTexture {
  const ctx = scan(source, 1024);
  const rng = randomStream(941 + id);
  // 降低採樣時的褐色偏色，並沿輪胎經常行經的位置保留較深的磨痕。
  ctx.globalCompositeOperation = 'color';
  ctx.fillStyle = '#777b81';
  ctx.fillRect(0, 0, 1024, 1024);
  const wear = ctx.createLinearGradient(0, 0, 1024, 0);
  for (const [u, level] of [
    [0, 0],
    [0.08, 45],
    [0.135, 71],
    [0.186, 32],
    [0.26, 76],
    [0.33, 39],
    [0.4, 74],
    [0.5, 51],
  ]) {
    const rgb = 'rgb(' + [level, level, level].join(',') + ')';
    wear.addColorStop(u, rgb);
    if (u !== 0.5) wear.addColorStop(1 - u, rgb);
  }
  ctx.globalCompositeOperation = 'color-dodge';
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.globalCompositeOperation = 'source-over';
  for (const tire of [191, 338, 686, 833]) {
    ctx.beginPath();
    for (let j = 0; j < 112; j++) {
      const y = rng() * 1024;
      const x = tire + (rng() - 0.5) * 83 + Math.sin((y * Math.PI) / 512) * 6;
      const h = rng() * 165;
      ctx.rect(x, y, 1.3, h);
      if (y + h > 1024) ctx.rect(x, y - 1024, 1.3, h);
    }
    ctx.fillStyle = '#0b0e171e';
    ctx.fill();
  }
  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) {
      ctx.translate(1024, 0);
      ctx.scale(-1, 1);
    }
    gutter(ctx, id === 1 || id === 3, rng);
    paintStripe(ctx, 57, 15, '#fffbedde', rng);
    ctx.restore();
  }
  paintStripe(ctx, 504, 16, '#ffab32ee', rng);
  for (let y = 110; y < 1024; y += 512) {
    ctx.fillStyle = '#584535';
    ctx.fillRect(507, y, 10, 13);
    ctx.fillStyle = '#ffe4a0';
    ctx.fillRect(508, y + 1, 8, 8);
    ctx.fillStyle = '#fff9da';
    ctx.fillRect(508, y + 8, 8, 2);
  }
  return texture(ctx, 8);
}

export function detailWall(id: number, source: HTMLImageElement): THREE.CanvasTexture {
  const ctx = scan(source, 512);
  const rng = randomStream(45 + id);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.63;
  ctx.drawImage(source, 0, 0, 512, 512);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  // 混凝土接縫旁的水漬及洩水孔；圖樣在坡度變化時仍然能平鋪。
  for (const [x, y] of [
    [170, 77],
    [422, 315],
  ]) {
    const stain = ctx.createLinearGradient(0, y, 0, y + 177);
    stain.addColorStop(0, '#262a2294');
    stain.addColorStop(0.45, '#3b412b36');
    stain.addColorStop(1, '#272f2400');
    ctx.fillStyle = stain;
    for (let i = 0; i < 18; i++) {
      ctx.fillRect(x + (rng() - 0.5) * 21, y, 1.7, 56 + rng() * 118);
    }
    for (const [dy, r, color] of [
      [2, 8, '#d8cbb2'],
      [0, 8, '#504e47'],
      [0, 6, '#20231f'],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y + dy, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  return texture(ctx, 4);
}
