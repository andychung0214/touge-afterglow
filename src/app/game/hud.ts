import { clamp, clock, type Driver, type Mode } from './drive';
import type { Track } from './track';

type Pen = CanvasRenderingContext2D;
const red = '#ff482b';
const white = '#fffaf2';
const dim = '#c2cedb';
const ink = '#07101e';
const gold = '#ffca60';
const tau = 2 * Math.PI;
const condensed = '"Barlow Condensed", "Microsoft JhengHei", sans-serif';
const digital = '"Orbitron", sans-serif';

function text(
  c: Pen,
  value: string,
  x: number,
  y: number,
  size: number,
  color = white,
  align: CanvasTextAlign = 'left',
  width = 500,
  face = condensed,
) {
  c.fillStyle = color;
  c.font = face === digital ? `900 ${size}px ${face}` : `italic 700 ${size}px ${face}`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(value, x, y, width);
}

function polygon(c: Pen, fill: string | CanvasGradient, ...points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function arc(
  c: Pen,
  x: number,
  y: number,
  r: number,
  start: number,
  end: number,
  width: number,
  color: string | CanvasGradient,
) {
  c.beginPath();
  c.arc(x, y, r, start, end);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function disk(c: Pen, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function stripe(c: Pen, x: number, y: number, w: number, h: number, color: string) {
  const dx = 0.26 * h;
  polygon(c, color, x + dx, y, x + w + dx, y, x + w, y + h, x, y + h);
}

function flag(c: Pen, x: number, y: number) {
  for (let i = 0; i < 12; i++) {
    c.fillStyle = (i + Math.floor(i / 4)) % 2 ? white : ink;
    c.fillRect(x + (i % 4) * 4, y + Math.floor(i / 4) * 4, 4, 4);
  }
}

function timing(
  c: Pen,
  d: Driver,
  other: Driver | undefined,
  track: Track,
  mode: Mode,
  player: number,
  time: number,
  best?: number,
) {
  const gap = d.distance - (other?.distance ?? 0);
  const ahead =
    !other ||
    (d.finish && other.finish
      ? d.finish <= other.finish
      : gap > 0 || (gap === 0 && d.offset < other.offset));
  const primary = mode === 'duel' && player === 1 ? '#59caff' : red;
  const title =
    mode === 'duel'
      ? `P${player + 1}`
      : mode === 'time'
        ? 'TIME ATTACK'
        : mode === 'online'
          ? 'ONLINE'
          : 'STORY';
  const fade = c.createLinearGradient(0, 0, 265, 0);
  fade.addColorStop(0, '#050d1ae8');
  fade.addColorStop(1, '#0a1422aa');
  polygon(c, fade, 10, 0, 269, 0, 249, 74, -9, 74);
  stripe(c, -9, 0, 5, 74, primary);
  stripe(c, 0, 0, 3, 74, '#ffffff80');
  if (other) {
    text(c, ahead ? '1' : '2', 31, 31, 53, white, 'center');
    text(c, '/ 2', 49, 39, 22, dim);
    const meters = Math.round(Math.abs(gap));
    text(
      c,
      (meters ? (ahead ? '+' : '−') : '') + meters + ' M',
      35,
      61,
      15,
      ahead ? white : gold,
      'center',
      66,
    );
  } else {
    text(c, 'STAGE', 42, 19, 14, dim, 'center');
    text(c, '0' + (track.id + 1), 38, 47, 36, white, 'center', 56, digital);
  }
  stripe(c, 75, 10, 1.4, 54, '#ffffff55');
  text(c, title, 103, 17, 15, mode === 'duel' ? primary : dim, 'left', 75);
  text(c, track.english, 246, 17, 15, white, 'right', 77);
  text(c, clock(d.finish ?? time), 95, 46, 23, white, 'left', 149, digital);
  if (mode === 'time' && best) {
    stripe(c, 92, 65, 149, 21, '#0a1322e8');
    text(c, 'BEST', 104, 75, 13, gold);
    text(c, clock(best), 233, 75, 12, white, 'right', 90, digital);
  }
}

function progress(c: Pen, d: Driver, other: Driver | undefined, track: Track, width: number) {
  const pct = clamp(d.distance / track.length, 0, 1);
  const end = width - 30;
  stripe(c, -9, 0, width + 12, 35, '#07111eb8');
  text(c, Math.floor(pct * 100) + '%', 8, 16, 21, white, 'left', 44);
  c.fillStyle = '#b7cee056';
  c.fillRect(59, 15, end - 59, 5);
  const x = 59 + (end - 59) * pct;
  c.fillStyle = red;
  c.fillRect(59, 15, x - 59, 5);
  if (other) {
    const ox = 59 + (end - 59) * clamp(other.distance / track.length, 0, 1);
    polygon(c, gold, ox - 4, 6, ox + 4, 6, ox, 13);
  }
  stripe(c, x - 3, 11, 4, 13, white);
  flag(c, end + 6, 11);
}

/** 以車頭朝上，把路線投影到車輛所在位置的切平面。 */
function navigation(c: Pen, d: Driver, other: Driver | undefined, track: Track) {
  c.save();
  const r = 93;
  const bg = c.createRadialGradient(0, 13, 4, 0, 0, r + 6);
  bg.addColorStop(0, '#030916b3');
  bg.addColorStop(0.9, '#03091685');
  bg.addColorStop(1, '#03091600');
  disk(c, 0, 0, r + 6, bg);
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4;
    arc(c, 0, 0, r, a + 0.1, a + 1.47, 1.3, '#f7f8ff78');
    arc(c, 0, 0, r, a - 0.033, a + 0.033, 4, '#f7f8ffbd');
  }

  const here = track.sample(d.distance);
  const cs = Math.cos(here.yaw);
  const sn = Math.sin(here.yaw);
  const scale = 0.46 - clamp(d.speed / 470, 0, 0.12);
  function point(distance: number, offset = 0) {
    const sample = track.sample(distance);
    const dx = sample.x - here.x + offset * Math.cos(sample.yaw);
    const dz = sample.z - here.z + offset * Math.sin(sample.yaw);
    return { x: scale * (dx * cs + dz * sn), y: 41 + scale * (dz * cs - dx * sn) };
  }

  c.beginPath();
  c.arc(0, 0, r - 3, 0, tau);
  c.clip();
  c.lineJoin = c.lineCap = 'round';
  const end = Math.min(track.length, d.distance + 480);
  const start = Math.max(0, d.distance - 155);
  const path = (from: number, to: number, color: string) => {
    const first = point(from);
    c.beginPath();
    c.moveTo(first.x, first.y);
    for (let i = from + 4; i < to; i += 4) {
      const p = point(i);
      c.lineTo(p.x, p.y);
    }
    const last = point(to);
    c.lineTo(last.x, last.y);
    c.lineWidth = 11;
    c.strokeStyle = '#041021e8';
    c.stroke();
    c.lineWidth = 6;
    c.strokeStyle = color;
    c.stroke();
  };
  path(start, d.distance, '#9baabd');
  path(d.distance, end, white);
  if (end >= track.length) {
    const p = point(track.length);
    flag(c, p.x - 8, p.y - 10);
  }
  if (other && other.distance >= start && other.distance <= end) {
    const p = point(other.distance, other.offset);
    // 近身攻防時將兩個標記稍微分開，讓玩家仍看得到對手所在的方向。
    const dx = p.x - d.offset * scale;
    const dy = p.y - 41;
    const length = Math.hypot(dx, dy);
    if (length > 0 && length < 20) {
      p.x += dx * (20 / length - 1);
      p.y += dy * (20 / length - 1);
    }
    disk(c, p.x, p.y, 7, ink);
    disk(c, p.x, p.y, 5, gold);
  }
  c.translate(d.offset * scale, 41);
  c.rotate(d.yaw);
  polygon(c, red, 0, -16, 11, 11, 0, 7, -11, 11);
  c.lineWidth = 2.5;
  c.strokeStyle = white;
  c.stroke();
  c.restore();
}

/** 依第一個有明顯方向變化的彎道預告，不將連續反向彎合併。 */
function corner(c: Pen, d: Driver, track: Track) {
  const horizon = Math.min(track.length, d.distance + clamp(d.speed * 4.3, 115, 210));
  for (let pos = d.distance + 3; pos < horizon; pos += 6) {
    const start = track.sample(pos).yaw;
    const change = track.sample(pos + 24).yaw - start;
    if (Math.abs(change) < 0.3) continue;
    let angle = Math.abs(change);
    for (let step = 32; step <= 104; step += 8) {
      const delta = Math.abs(track.sample(pos + step).yaw - start);
      if (delta < angle) break;
      angle = delta;
    }
    const side = Math.sign(change);
    const hairpin = angle > 2;
    const sharp = hairpin || Math.abs(change) > 0.62;
    const distance = Math.round((pos - d.distance) / 10) * 10;
    const accent = sharp ? red : gold;
    stripe(c, -67, 0, 125, 45, '#06101eda');
    stripe(c, -67, 0, 4, 45, accent);
    c.save();
    c.translate(-34, 23);
    c.scale(side, 1);
    c.strokeStyle = accent;
    c.lineJoin = 'round';
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(-10, 13);
    if (hairpin) {
      c.lineTo(-10, -2);
      c.arc(0, -2, 10, Math.PI, tau);
      c.lineTo(10, 7);
      c.stroke();
      polygon(c, accent, 2, 4, 18, 4, 10, 14);
    } else {
      c.lineTo(-10, 3);
      c.quadraticCurveTo(-10, -8, 1, -8);
      c.lineTo(7, -8);
      c.stroke();
      polygon(c, accent, 5, -16, 5, 0, 16, -8);
    }
    c.restore();
    text(
      c,
      (side > 0 ? '右' : '左') + (hairpin ? '髮夾彎' : sharp ? '急彎' : '彎'),
      19,
      13,
      13,
      white,
      'center',
      66,
    );
    text(c, distance ? distance + ' M' : 'NOW', 15, 32, 20, sharp ? gold : white, 'center');
    return;
  }
}

function speedometer(c: Pen, d: Driver) {
  const start = Math.PI * 0.78;
  const step = (Math.PI * 1.44) / 54;
  const rpm = d.rpm / 9000;
  const high = d.rpm > 7300;
  const shade = c.createRadialGradient(0, 0, 38, 0, 0, 132);
  shade.addColorStop(0, '#020a18af');
  shade.addColorStop(0.78, '#06101ecb');
  shade.addColorStop(1, '#06101e00');
  disk(c, 0, 0, 132, shade);
  arc(c, 0, 0, 87, start, start + step * 54, 2, '#ffffff88');
  for (let i = 0; i < 54; i++) {
    const a = start + i * step;
    const active = rpm * 54 > i;
    const hot = i >= 43;
    arc(
      c,
      0,
      0,
      96,
      a,
      a + step * 0.79,
      11,
      active ? (hot || high ? red : white) : hot ? '#d43e37a1' : '#f8fafb47',
    );
  }
  for (let i = 0; i <= 9; i++) {
    const a = start + i * step * 6;
    text(c, String(i), Math.cos(a) * 114, Math.sin(a) * 114, 16, i > 7 ? '#ff8065' : white, 'center');
  }
  c.save();
  c.rotate(start + step * 54 * rpm);
  polygon(c, red, 113, 0, 78, -5, 70, 0, 78, 5);
  c.restore();
  text(c, 'RPM × 1000', 0, -59, 13, dim, 'center');
  text(c, d.kph.toString(), -1, -7, 88, white, 'center', 126);
  text(c, 'KM/H', -23, 44, 20, dim, 'center');
  stripe(c, 5, 28, 38, 32, red);
  text(c, d.gear.toString(), 28, 44, 25, white, 'center', 30, digital);
  c.translate(0, 5);
  stripe(c, -100, 81, 192, 30, '#07101dda');
  stripe(c, -100, 81, 6, 30, red);
  stripe(c, -90, 81, 3, 30, red);
  text(c, 'DRIFT', -75, 96, 17, d.drift ? gold : dim);
  text(c, String(Math.floor(d.points)).padStart(5, '0'), 80, 97, 19, white, 'right', 107, digital);
  if (d.drift || d.draft > 0.01) {
    stripe(c, -79, 115, 151, 27, d.drift ? red : '#1972aa');
    const combo = (1 + Math.min(2, d.chain / 500)).toFixed(1);
    text(c, d.drift ? 'CHAIN  × ' + combo : 'SLIPSTREAM', -2, 128, 19, white, 'center');
  }
}

function cockpitInterior(c: Pen, w: number, h: number, d: Driver) {
  c.save();
  const r = Math.min(w * 0.36, h * 0.264);
  const y = h - r * 0.06;
  const glass = c.createLinearGradient(0, 0, 0, h * 0.24);
  glass.addColorStop(0, '#081733bc');
  glass.addColorStop(1, '#18448000');
  c.fillStyle = glass;
  c.fillRect(0, 0, w, h * 0.24);
  polygon(c, '#040711', 0, 0, w, 0, w, h * 0.08, w * 0.66, h * 0.016, w * 0.34, h * 0.016, 0, h * 0.08);
  for (let side = 0; side < 2; side++) {
    c.save();
    c.translate(side * w, 0);
    c.scale(side ? -w : w, h);
    polygon(c, '#080c13', 0, 0.52, 0.112, 0, 0.177, 0, 0.022, 0.82, 0, 0.92);
    polygon(c, '#202635', 0, 0.56, 0.11, 0.055, 0.157, 0.02, 0, 0.78);
    polygon(c, '#384355', 0.164, 0.036, 0.166, 0.05, 0.025, 0.754, 0.018, 0.758);
    polygon(c, '#111521', 0, 0.73, 0.045, 0.7, 0.085, 0.87, 0, 0.91);
    c.restore();
  }
  const top = y - r * 0.53;
  const dash = c.createLinearGradient(0, top, 0, h);
  dash.addColorStop(0, '#313949');
  dash.addColorStop(0.24, '#161d2b');
  dash.addColorStop(0.28, '#090d13');
  dash.addColorStop(0.32, '#1e2734');
  dash.addColorStop(1, '#06090e');
  polygon(c, dash, 0, top - r * 0.09, w / 2, top + 3, w, top - r * 0.09, w, h, 0, h);
  c.translate(w / 2, y);
  c.scale(r / 100, r / 100);
  for (const x of [-160, 160]) {
    polygon(c, '#080b10', x - 39, -32, x + 37, -32, x + 34, 2, x - 37, 2);
    c.fillStyle = '#242a36';
    for (let i = 0; i < 6; i++) c.fillRect(x - 33, -28 + i * 5, 65, 1.4);
  }

  // 儀表罩與雙指針儀表跟隨實際車速、引擎轉速。
  c.fillStyle = '#111720';
  c.beginPath();
  c.moveTo(-111, 0);
  c.lineTo(-88, -66);
  c.bezierCurveTo(-76, -103, 76, -103, 88, -66);
  c.lineTo(111, 0);
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#313844';
  c.stroke();
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 37, -41);
    disk(c, 0, 0, 34, '#05070b');
    arc(c, 0, 0, 35, 0, tau, 2, '#525965');
    const start = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    for (let i = 0; i <= 40; i++) {
      const a = start + (i * sweep) / 40;
      const major = i % 5 === 0;
      arc(
        c,
        0,
        0,
        major ? 27 : 29,
        a,
        a + (major ? 0.05 : 0.025),
        major ? 6 : 3,
        side < 0 && i > 32 ? red : '#e3dcc7',
      );
      if (major)
        text(
          c,
          String((i / 5) * (side < 0 ? 1 : 30)),
          Math.cos(a) * 19,
          Math.sin(a) * 19,
          5,
          white,
          'center',
        );
    }
    c.rotate(start + sweep * (side < 0 ? d.rpm / 9000 : Math.min(1, d.kph / 240)));
    polygon(c, '#ff512b', 27, 0, -4, -1.5, -4, 1.5);
    disk(c, 0, 0, 3.6, '#242837');
    c.restore();
  }

  // 方向盤外圈、縫線與中央定位帶共用轉向角。
  c.rotate(d.steer * 1.48);
  const metal = c.createLinearGradient(0, -30, 0, 30);
  metal.addColorStop(0, '#5a6371');
  metal.addColorStop(0.54, '#151a24');
  metal.addColorStop(1, '#070a0e');
  for (let i = 0; i < 3; i++) {
    c.save();
    c.rotate([0, Math.PI, Math.PI / 2][i]);
    polygon(c, metal, 0, -17, 92, -9, 96, 12, 0, 20);
    for (const x of [44, 66]) {
      disk(c, x, 1, 6, '#04060c');
      arc(c, x, 1, 6, 0.3, 2.8, 0.95, '#58606d');
    }
    c.restore();
  }
  const leather = c.createRadialGradient(0, 0, 84, 0, 0, 104);
  leather.addColorStop(0, '#06070a');
  leather.addColorStop(0.4, '#252932');
  leather.addColorStop(0.72, '#10121a');
  leather.addColorStop(1, '#030508');
  arc(c, 0, 0, 94, 0, tau, 20, leather);
  c.setLineDash([2, 2.5]);
  arc(c, 0, 0, 87, 0, tau, 0.8, '#ab382b');
  c.setLineDash([]);
  arc(c, 0, 0, 94, 1.5 * Math.PI - 0.05, 1.5 * Math.PI + 0.05, 20, red);
  disk(c, 0, 0, 29, '#0b0e14');
  arc(c, 0, 0, 26, 0, tau, 2, '#353c4a');
  for (let i = 0; i < 6; i++)
    disk(c, 22 * Math.cos((i * tau) / 6), 22 * Math.sin((i * tau) / 6), 1.9, '#88919b');
  disk(c, 0, 0, 16, '#202530');
  for (let i = 0; i < 3; i++) stripe(c, i * 6 - 10, -6, 4, 12, i === 2 ? red : white);
  c.restore();
}

export function drawHud(
  c: Pen,
  w: number,
  h: number,
  driver: Driver,
  opponent: Driver | undefined,
  track: Track,
  mode: Mode,
  playerIndex: number,
  time: number,
  cockpit: boolean,
  touch: boolean,
  best?: number,
): void {
  if (w < 1 || h < 1) return;
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  if (cockpit) cockpitInterior(c, w, h, driver);
  if (driver.hit > 0) {
    const flash = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
    flash.addColorStop(0.53, '#ff482b00');
    flash.addColorStop(1, `rgba(255,72,43,${driver.hit})`);
    c.fillStyle = flash;
    c.fillRect(0, 0, w, h);
  }

  // 每個分割畫面分別換算為邏輯尺寸，預留右上功能鍵與左右觸控踏板。
  const scale = clamp(Math.min(w / 1100, h / 620), 0.68, 1.32);
  c.scale(scale, scale);
  const width = w / scale;
  const height = h / scale;
  const pad = clamp(Math.min(width, height) * 0.042, 16, 34);
  const wide = width > 905;
  const infoScale = clamp(((w - 155) / scale - pad) / 270, 0.58, 1);
  c.save();
  c.translate(pad, pad * 0.78);
  c.scale(infoScale, infoScale);
  timing(c, driver, opponent, track, mode, playerIndex, time, best);
  c.restore();

  c.save();
  const progressWidth = wide ? 315 : 238 * infoScale;
  const progressTop = wide ? pad * 0.78 : pad + 85 * infoScale;
  c.translate(wide ? (width - progressWidth) / 2 : pad, progressTop);
  progress(c, driver, opponent, track, progressWidth);
  c.restore();
  c.save();
  if (wide) c.translate(width / 2, progressTop + 46);
  else if (width > 710) c.translate(width / 2 + 18, pad);
  else c.translate(width - pad - 70, progressTop - 4);
  corner(c, driver, track);
  c.restore();

  const wheel = cockpit && width < 710 ? Math.min(width * 0.36, height * 0.264) * 1.12 : 0;
  const base = height - Math.max(touch ? 94 / scale : pad, wheel);
  const free = base - (wide ? 94 : progressTop + 38);
  const meter = clamp(Math.min(width / 710, free / 282), 0.48, 1);
  c.save();
  c.translate(pad + 98 * meter, base - 101 * meter);
  c.scale(meter, meter);
  navigation(c, driver, opponent, track);
  c.restore();
  c.save();
  c.translate(width - pad - 121 * meter, base - 150 * meter);
  c.scale(meter, meter);
  speedometer(c, driver);
  c.restore();
  c.restore();
}
