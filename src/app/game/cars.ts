import * as T from 'three';
import { finishes } from './cars-reflection';
import { blend, lensGlow, lightPools, mix, Surface, tau, type Point } from './cars-parts';

const trim = 0x10131b,
  rubber = 0x0e1016,
  metal = 0x9da5b3,
  steel = 0x505868;
const red = 0xff2619,
  amber = 0xff8d24,
  white = 0xfff6d9;
const sides = [-1, 1];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// 長、寬、高、軸距、前軸位置、輪胎半徑、車頭與車尾高度、A/C 柱座標皆以公尺表示。
const profiles = [
  {
    l: 4.18,
    w: 1.64,
    h: 1.315,
    wb: 2.4,
    front: -1.26,
    r: 0.295,
    nose: 0.71,
    tail: 0.89,
    cabin: [-0.82, -0.11, 0.84, 1.91],
    color: 0xf1f1ee,
    number: '86-24',
    spokes: 8,
  },
  {
    l: 4.28,
    w: 1.76,
    h: 1.23,
    wb: 2.43,
    front: -1.24,
    r: 0.317,
    nose: 0.638,
    tail: 0.914,
    cabin: [-0.8, 0.06, 0.67, 1.69],
    color: 0xffbf0b,
    number: '13-70',
    spokes: 5,
  },
  {
    l: 4.55,
    w: 1.76,
    h: 1.345,
    wb: 2.615,
    front: -1.36,
    r: 0.32,
    nose: 0.785,
    tail: 0.97,
    cabin: [-0.83, -0.07, 0.87, 1.59],
    color: 0x525968,
    number: '32-26',
    spokes: 6,
  },
  {
    l: 4.315,
    w: 1.69,
    h: 1.27,
    wb: 2.43,
    front: -1.27,
    r: 0.306,
    nose: 0.7,
    tail: 0.903,
    cabin: [-0.765, 0.015, 0.77, 1.89],
    color: 0xeeeef1,
    number: '70-13',
    spokes: 7,
  },
  {
    l: 4.31,
    w: 1.695,
    h: 1.415,
    wb: 2.51,
    front: -1.3,
    r: 0.314,
    nose: 0.78,
    tail: 0.975,
    cabin: [-0.96, -0.28, 0.96, 1.59],
    color: 0x242732,
    number: '63-03',
    spokes: 10,
  },
  {
    l: 4.47,
    w: 1.69,
    h: 1.295,
    wb: 2.475,
    front: -1.31,
    r: 0.31,
    nose: 0.724,
    tail: 0.901,
    cabin: [-0.82, -0.04, 0.79, 1.49],
    color: 0x9ec6b8,
    number: '13-18',
    spokes: 5,
  },
];

function wheel(id: number, r: number, spokes: number) {
  const surface = new Surface();
  const rim = r * (id === 0 ? 0.64 : 0.704);
  const edge = id === 0 ? 0.099 : 0.112;
  const section = (x: number, radius: number, x2: number, radius2: number, color: number, face: Point) => {
    surface.grid(28, 1, color, face, (u, v) => {
      const h = mix(radius, radius2, v);
      return [mix(x, x2, v), h * Math.cos(u * tau), h * Math.sin(u * tau)];
    });
  };
  section(-edge, r * 0.95, -edge + 0.02, r, rubber, [-1, 1, 0]);
  section(-edge + 0.02, r, edge - 0.02, r, 0x18191e, [0, 1, 0]);
  section(edge - 0.02, r, edge, r * 0.94, rubber, [1, 1, 0]);
  section(edge, r * 0.94, edge + 0.006, rim + 0.012, 0x15151a, [1, 0, 0]);
  section(edge + 0.006, rim + 0.012, edge, rim, rubber, [1, 0, 0]);
  section(edge, rim, edge + 0.004, rim - 0.013, 0xdde1e7, [1, 0, 0]);
  section(edge + 0.004, rim - 0.013, 0.065, rim - 0.024, steel, [0, -1, 0]);
  section(0.065, rim - 0.024, 0.065, 0, trim, [1, 0, 0]);
  section(-edge, r * 0.95, -edge, 0, rubber, [-1, 0, 0]);
  section(0.069, rim - 0.038, 0.069, 0, 0x59606c, [1, 0, 0]);
  const alloy = [0x3b3d44, 0xc3cad6, 0x787e89, 0xbbbdc0, 0xd1b477, 0xe7e9ef][id];
  for (let i = 0; i < spokes; i++) {
    const angle = (tau * i) / spokes;
    const p = (k: number, sign: number, inset = 0): Point => {
      const a = angle + sign * (k ? 0.118 : 0.36) + k * (id === 1 ? 0.14 : 0);
      const distance = k ? rim - 0.009 : 0.034;
      return [edge - inset - 0.011 * (1 - k), Math.cos(a) * distance, Math.sin(a) * distance];
    };
    surface.quad(p(0, -1), p(0, 1), p(1, 1), p(1, -1), alloy, [1, 0, 0]);
    for (const sign of sides) {
      surface.quad(p(0, sign), p(1, sign), p(1, sign, 0.02), p(0, sign, 0.02), steel, [
        0,
        -sign * Math.sin(angle),
        sign * Math.cos(angle),
      ]);
    }
  }
  surface.tube([0.072, 0, 0], [0.105, 0, 0], 0.049, alloy, 12);
  surface.tube([0.104, 0, 0], [0.11, 0, 0], 0.026, trim, 12);
  const studs = id === 0 || id === 5 ? 4 : 5;
  for (let i = 0; i < studs; i++) {
    const y = 0.038 * Math.cos((i * tau) / studs),
      z = 0.038 * Math.sin((i * tau) / studs);
    surface.tube([0.103, y, z], [0.111, y, z], 0.007, 0xbfc5d1, 6);
  }
  return surface.mesh(new T.MeshPhongMaterial({ vertexColors: true, shininess: 48, specular: 0x252932 }));
}

function registration(id: number, number: string, z: number, y: number) {
  const plate = new T.MeshBasicMaterial({ color: 0xfafbed, toneMapped: false });
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f1f4e6';
      ctx.fillRect(0, 0, 384, 192);
      ctx.strokeStyle = '#9ba6a1';
      ctx.lineWidth = 4;
      ctx.strokeRect(5, 5, 374, 182);
      ctx.fillStyle = '#153b31';
      ctx.textAlign = 'center';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(['群馬  55', '群馬  301', '品川  303', '横浜  53', '宇都宮  54', '熊谷  57'][id], 192, 57);
      ctx.font = 'bold 51px sans-serif';
      ctx.fillText('と', 46, 140);
      ctx.font = 'bold 105px Arial';
      ctx.fillText(number, 219, 161);
      for (const x of [42, 342]) {
        ctx.beginPath();
        ctx.arc(x, 39, 7, 0, tau);
        ctx.fill();
      }
      plate.map = new T.CanvasTexture(canvas);
      plate.map.colorSpace = T.SRGBColorSpace;
    }
  }
  const mesh = new T.Mesh(new T.PlaneGeometry(0.342, 0.174), plate);
  mesh.position.set(0, y, z);
  if (z < 0) mesh.rotation.y = Math.PI;
  return mesh;
}

export function createCar(id: number, paint?: string, trackId?: number, reflections = true) {
  if (!profiles[id]) id = 0;
  const model = profiles[id];
  const { front, nose, tail, r, wb, h, cabin, number, spokes } = model;
  const color = paint ? new T.Color(paint).getHex() : model.color;
  const [baseA, topA, topC, baseC] = cabin;
  const rear = front + wb,
    l = model.l / 2,
    w = model.w / 2;
  const rounded = id === 1,
    panda = id === 0;
  const cut = rounded ? 0.17 : 0.106;
  const end = l - cut;
  const body = new Surface(),
    matte = new Surface(),
    glass = new Surface();
  const lamps = new Surface(),
    brakes = new Surface();
  const root = new T.Group();
  root.name = ['AE86', 'FD3S', 'BNR32', 'FC3S', 'CE9A', 'S13'][id];
  const arch = r + 0.038;
  const width = (z: number) => {
    const flare = Math.min(Math.abs(z - front), Math.abs(z - rear));
    const fender = rounded ? 0.056 : 0.026;
    const tip = clamp((Math.abs(z) - 1.47) / (end - 1.47));
    return w * (1 - fender * clamp((flare - 0.16) / 0.56) - tip * tip * (rounded ? 0.082 : 0.034));
  };
  const deck = (z: number) => {
    const cowl = h * (rounded ? 0.67 : 0.642);
    const hatch = tail - 0.015;
    if (z < baseA) {
      const t = clamp((baseA - z) / (end + baseA));
      return mix(cowl, nose, rounded ? t * t * t : t);
    }
    if (z > baseC) return mix(hatch, tail, clamp((z - baseC) / (end - baseC)));
    return mix(cowl, hatch, (z - baseA) / (baseC - baseA));
  };
  const edgeZ = (x: number, sign: number) => sign * (l - cut * Math.pow(Math.abs(x) / width(sign * end), 4));
  const wheelDistance = (z: number) => Math.min(Math.abs(z - front), Math.abs(z - rear));
  const lowerColor = panda ? trim : id === 5 ? 0x858b91 : color;
  const belt = (z: number) => deck(z) - (rounded ? 0.09 : 0.077);
  const profile = (s: number, z: number, row: number, floor: number): Point => {
    const flare = clamp((0.55 - wheelDistance(z)) / 0.2);
    const top = Math.max(floor + 0.01, belt(z));
    const y = [
      0.154,
      0.19,
      0.224,
      0.413,
      0.442,
      0.478,
      0.507,
      top - 0.05,
      top,
      deck(z) - 0.034,
      deck(z) - 0.022,
    ][row];
    const amount = [0.921, 0.975, 0.969, 0.987, 0.999, 0.999, 0.992, 1, 0.992, 0.93, 0.842][row];
    return [s * width(z) * mix(amount, 1, flare * clamp((floor + 0.07 - y) * 10)), Math.max(y, floor), z];
  };

  // 輪拱端點採用相同的縱向座標，讓切口垂直落到側裙，輪胎保持獨立。
  const slices: [number, number][] = [[-end, 0.154]];
  for (const axle of [front, rear]) {
    const gap = slices[slices.length - 1][0];
    for (let i = 1; i <= 10; i++) slices.push([mix(gap, axle - arch, i / 10), 0.154]);
    for (let i = 0; i <= 22; i++) {
      const t = (Math.PI * i) / 22;
      slices.push([axle - arch * Math.cos(t), r + arch * Math.sin(t)]);
    }
    slices.push([axle + arch, 0.154]);
  }
  for (let i = 1; i <= 10; i++) slices.push([mix(rear + arch, end, i / 10), 0.154]);
  const colors = [
    trim,
    lowerColor,
    lowerColor,
    lowerColor,
    panda ? trim : color,
    panda || id === 3 ? trim : color,
    color,
    color,
    color,
    color,
  ];
  for (const s of sides) {
    for (let k = 0; k < colors.length; k++) {
      body.grid(slices.length - 1, 1, colors[k], [s, k >= 8 ? 1 : 0, 0], (u, v) => {
        const [z, floor] = slices[Math.round(u * (slices.length - 1))];
        return profile(s, z, k + v, floor);
      });
    }
    for (const axle of [front, rear]) {
      const arc = (u: number, radius: number, inset: number): Point => {
        const z = axle - Math.cos(u * Math.PI) * radius;
        return [s * (width(z) - inset), r + Math.sin(u * Math.PI) * radius, z];
      };
      body.grid(22, 1, color, [s, 0, 0], (u, v) => arc(u, arch + v * 0.019, -0.009 + v * 0.01));
      matte.grid(22, 1, rubber, [0, -1, -1], (u, v) => arc(u, arch, -0.009 + v * 0.284));
      for (const t of [0, 1]) {
        const [x, , z] = arc(t, arch, 0);
        matte.box(x - s * 0.122, 0.23, z, 0.25, 0.16, 0.026, trim);
      }
    }
    matte.box(s * (w - 0.048), 0.16, (front + rear) / 2, 0.05, 0.066, wb - arch * 2 - 0.013, trim);
  }
  matte.box(0, 0.28, 0, model.w - 0.496, 0.31, model.l - 0.325, rubber);

  // 引擎蓋、行李廂與曲面保險桿。
  const hoodY = (x: number, z: number) => deck(z) - 0.022 * (x / (width(z) * 0.842)) ** 2;
  body.grid(16, slices.length - 1, color, [0, 1, 0], (u, v) => {
    const z = slices[Math.round(v * (slices.length - 1))][0],
      x = (u * 2 - 1) * width(z) * 0.842;
    return [x, hoodY(x, z), z];
  });
  for (const s of sides) {
    const z = s * end;
    for (let k = 0; k < colors.length; k++) {
      body.grid(24, 1, colors[k], [0, 0, s], (u, v) => {
        const [a, y] = profile(1, z, k + v, 0.154);
        const x = (2 * u - 1) * a;
        const top = k + v === colors.length;
        const bulge = k + v < 4 ? 0.012 : 0;
        return [x, top ? hoodY(x, z) : y, edgeZ(x, s) + s * bulge];
      });
    }
    body.grid(16, 1, color, [0, 1, s], (u, v) => {
      const x = (u * 2 - 1) * width(z) * 0.842;
      return [x, hoodY(x, z), mix(z, edgeZ(x, s), v)];
    });
    for (const side of sides) {
      for (let k = 0; k < colors.length; k++) {
        body.grid(1, 1, colors[k], [side, 0, s], (u, v) => {
          const [x, y] = profile(side, z, k + v, 0.154);
          return [x, y, mix(z, edgeZ(x, s) + s * (k + v < 4 ? 0.012 : 0), u)];
        });
      }
    }
  }
  // 玻璃以同一組 A 柱、C 柱邊界接合側窗和車頂。
  const roofHalf = w * (rounded ? 0.696 : 0.743);
  const roofCorner = h - (rounded ? 0.054 : 0.039);
  const sideWindow = (s: number, u: number, v: number): Point => {
    const a = mix(baseA, topA, v),
      b = mix(baseC, topC, v);
    const z = mix(a, b, u);
    const base = mix(baseA, baseC, u);
    const y = mix(deck(base) - 0.043, roofCorner, v);
    const x = mix(width(base) * 0.923, roofHalf, v) + 0.018 * Math.sin(v * Math.PI);
    return [s * x, y, z];
  };
  const windscreen = (s: number, u: number, v: number): Point => {
    const [x, y, z] = sideWindow(1, s < 0 ? 0 : 1, v);
    const q = 1 - u * u;
    return [u * x, y + q * mix(0.04, h - roofCorner, v), z + s * q * mix(rounded ? 0.13 : 0.081, 0.05, v)];
  };
  for (const s of sides) {
    const screenStrip = (
      target: Surface,
      shade: number,
      start: number,
      finish: number,
      low: number,
      high: number,
    ) =>
      target.grid(14, 4, shade, [0, 1, s], (u, v) => windscreen(s, mix(start, finish, u), mix(low, high, v)));
    screenStrip(matte, trim, -1, 1, 0, 0.044);
    screenStrip(matte, trim, -1, 1, 0.945, 1);
    const span = s === 1 ? (rounded ? 0.96 : 0.858) : 0.947;
    screenStrip(glass, 0x112132, -span, span, 0.044, 0.945);
    for (const sign of sides) {
      screenStrip(matte, trim, sign * span, sign * (span + 0.017), 0.044, 0.945);
      screenStrip(body, color, sign * (span + 0.017), sign, 0.044, 0.945);
    }
    if (s === 1) {
      for (let i = 1; i <= 9; i++) {
        const v = 0.066 + i * 0.08;
        matte.grid(12, 1, 0x6e5349, [0, 1, 1], (a, b) => {
          const p = windscreen(s, (2 * a - 1) * span * 0.97, v + 0.004 * b);
          return [p[0], p[1] + 0.006, p[2] + 0.003];
        });
      }
      if (panda || rounded || id === 3) {
        const pivot = windscreen(1, 0, 0.025);
        const join = windscreen(1, 0.47, 0.157);
        const tip = windscreen(1, 0.84, 0.21);
        matte.tube([0, pivot[1] + 0.009, pivot[2]], [join[0], join[1] + 0.03, join[2]], 0.011, trim, 5);
        matte.tube(
          [join[0] - 0.14, join[1] + 0.015, join[2] + 0.029],
          [tip[0], tip[1] + 0.019, tip[2]],
          0.012,
          trim,
          5,
        );
      }
    }
    const pane = (
      target: Surface,
      shade: number,
      l0: number,
      l1: number,
      r0: number,
      r1: number,
      y0 = 0.05,
      y1 = 0.932,
    ) => {
      target.grid(10, 5, shade, [s, 0, 0], (u, v) => {
        const height = mix(y0, y1, v);
        const from = mix(baseA, baseC, mix(l0, r0, u));
        const to = mix(topA, topC, mix(l1, r1, u));
        const start = mix(baseA, topA, height),
          finish = mix(baseC, topC, height);
        return sideWindow(s, (mix(from, to, height) - start) / (finish - start), height);
      });
    };
    const column = id === 4 ? 0.47 : 0.557,
      upper = id === 4 ? 0.465 : 0.636;
    const c0 = rounded ? 0.81 : id === 4 ? 0.917 : 0.855;
    const c1 = rounded ? 0.835 : 0.923;
    pane(matte, trim, 0, 0, 1, 1, 0, 0.05);
    pane(matte, trim, 0, 0, 1, 1, 0.932, 1);
    pane(body, color, 0, 0, 0.022, 0.038);
    pane(matte, trim, 0.022, 0.038, 0.035, 0.056);
    pane(glass, 0x0a1523, 0.035, 0.056, column - 0.018, upper - 0.029);
    pane(matte, trim, column - 0.018, upper - 0.029, column + 0.018, upper + 0.029);
    pane(glass, 0x111e2d, column + 0.018, upper + 0.029, c0, c1);
    pane(matte, trim, c0, c1, c0 + 0.012, c1 + 0.015);
    pane(body, color, c0 + 0.012, c1 + 0.015, 1, 1);
    const mirrorZ = baseA + 0.22;
    const mirrorY = deck(mirrorZ) + 0.051;
    matte.tube(
      [s * (w - 0.102), mirrorY - 0.045, mirrorZ + 0.042],
      [s * (w + 0.044), mirrorY, mirrorZ],
      0.022,
      trim,
    );
    body.tube(
      [s * (w - 0.01), mirrorY, mirrorZ],
      [s * (w + 0.154), mirrorY + 0.023, mirrorZ],
      0.076,
      panda ? trim : color,
      8,
      true,
      0.055,
    );
    glass.box(s * (w + 0.087), mirrorY + 0.013, mirrorZ + 0.058, 0.124, 0.073, 0.009, 0x92a4b0);
    const seam = (z: number) => {
      matte.grid(1, 6, 0x363a43, [s, 0, 0], (u, v) => {
        const [x, y] = profile(s, z, Math.round(2 + v * 6), 0.15);
        return [x + s * 0.003, y, z + u * 0.005];
      });
    };
    for (const z of [Math.max(front + arch + 0.04, baseA + 0.04), mix(baseA, baseC, column)]) seam(z);
    if (id === 4) seam(rear - arch - 0.06);
    for (const z of id === 4 ? [0.025, 0.756] : [mix(baseA, baseC, column) - 0.101]) {
      matte.box(s * (width(z) - 0.004), belt(z) - 0.095, z, 0.02, 0.044, 0.145, trim);
      matte.box(s * (width(z) + 0.01), belt(z) - 0.088, z, 0.012, 0.014, 0.109, steel);
    }
    // 引擎蓋接縫與前葉子板方向燈。
    matte.grid(15, 1, steel, [0, 1, 0], (u, v) => {
      const z = mix(baseA - 0.056, -end + 0.022, u),
        x = s * (width(z) * 0.8 + 0.006 * v);
      return [x, hoodY(x, z) + 0.004, z];
    });
    lamps.box(
      s * (width(front + arch + 0.035) - 0.002),
      0.558,
      front + arch + 0.049,
      0.016,
      0.027,
      0.083,
      amber,
    );
    if (rounded) {
      const slit = (a: number, b: number): Point => {
        const z = mix(front + arch + 0.06, front + arch + 0.14 + a * 0.127, b);
        return [s * (width(z) + 0.002), 0.248 + 0.319 * a, z];
      };
      matte.grid(1, 3, trim, [s, 0, 0], (u, v) => slit(v, u));
      matte.tube(slit(0.02, 0.99), slit(0.99, 0.99), 0.019, color);
      body.box(s * (w - 0.055), 0.171, 0.018, 0.068, 0.09, 1.73, color);
    }
  }
  body.grid(16, 10, color, [0, 1, 0], (u, v) => {
    const p = blend(windscreen(-1, u * 2 - 1, 1), windscreen(1, u * 2 - 1, 1), v);
    p[1] += (rounded ? 0.031 : 0.017) * Math.sin(v * Math.PI) * (1 - (u * 2 - 1) ** 2);
    return p;
  });

  // 前後燈罩與進氣口沿著保險桿表面成形。
  function panel(
    target: Surface,
    sign: number,
    x: number,
    y: number,
    span: number,
    height: number,
    shade: number,
    depth = 0.021,
  ) {
    target.grid(Math.max(3, Math.ceil(span * 15)), 1, shade, [0, 0, sign], (u, v) => {
      const px = x + span * (u - 0.5);
      return [px, y + height * (v - 0.5), edgeZ(px, sign) + sign * depth];
    });
  }
  const frontY = nose - 0.111;
  const popup = panda || rounded || id === 3;
  panel(matte, -1, 0, 0.323, rounded ? 0.92 : 0.775, 0.17, trim);
  for (let i = 0; i < 4; i++) panel(matte, -1, 0, 0.258 + 0.041 * i, 0.73, 0.012, steel, 0.027);
  if (!rounded) panel(matte, -1, 0, frontY, popup ? 1.43 : 0.587, popup ? 0.105 : 0.142, trim);
  if (!popup) {
    for (let i = 0; i < 3; i++) panel(matte, -1, 0, frontY - 0.041 + i * 0.041, 0.492, 0.009, steel, 0.027);
  }
  let headCenter: Point = [0.474, frontY, -l - 0.045];
  for (const s of sides) {
    if (popup) {
      const x = s * (w - 0.279),
        z = -end + (rounded ? 0.247 : 0.093);
      const y = hoodY(x, z);
      const top = y + (rounded ? 0.133 : 0.157);
      headCenter = [Math.abs(x), top - 0.09, z - 0.054];
      matte.box(x, y + 0.049, z + 0.027, 0.277, 0.174, 0.107, trim);
      lamps.box(x, top - 0.09, z - 0.031, 0.222, 0.107, 0.012, white);
      for (const a of sides) {
        const px = x + a * 0.139;
        matte.quad([px, y - 0.005, z], [px, top, z], [px, top - 0.085, z + 0.276], [px, y, z + 0.276], trim, [
          a,
          0,
          0,
        ]);
      }
      body.grid(1, 1, color, [0, 1, 0], (u, v) => [
        x + 0.29 * (u - 0.5),
        mix(top, top - 0.091, v),
        z - 0.028 + 0.332 * v,
      ]);
      panel(lamps, -1, x, frontY, 0.219, 0.061, rounded ? white : amber, 0.029);
      panel(lamps, -1, x - s * 0.145, frontY, 0.06, 0.06, white, 0.03);
    } else {
      const x = s * 0.517;
      panel(matte, -1, x, frontY, 0.481, 0.167, trim);
      panel(lamps, -1, x - s * 0.054, frontY, 0.338, 0.128, white, 0.026);
      panel(lamps, -1, x + s * 0.179, frontY, 0.096, 0.128, amber, 0.028);
      panel(matte, -1, x - s * 0.068, frontY, 0.014, 0.125, metal, 0.03);
    }
    panel(matte, -1, s * 0.551, 0.324, 0.223, 0.155, trim, 0.023);
    if (panda || id === 4) {
      const x = s * (panda ? 0.418 : 0.55);
      const z = edgeZ(x, -1) - 0.04;
      if (panda) {
        matte.box(x, 0.335, z, 0.179, 0.121, 0.046, trim);
        lamps.box(x, 0.335, z - 0.025, 0.151, 0.097, 0.01, 0xffdf64);
      } else {
        matte.tube([x, 0.337, z + 0.04], [x, 0.337, z], 0.104, trim, 20);
        lamps.tube([x, 0.337, z], [x, 0.337, z - 0.004], 0.086, 0xffeda5, 20);
      }
    } else {
      panel(lamps, -1, s * 0.548, 0.367, 0.148, 0.03, amber, 0.03);
    }
  }
  if (id === 3 || id === 4) {
    for (let i = 0; i < (id === 3 ? 1 : 4); i++) {
      const z = -1.47 + 0.097 * i,
        y = deck(z);
      const scoop = id === 3 ? 0.069 : 0.028;
      const target = id === 3 ? body : matte;
      const depth = id === 3 ? 0.328 : 0.066;
      target.grid(1, 1, id === 3 ? color : trim, [0, 1, 0], (u, v) => [
        (u - 0.5) * 0.526,
        mix(y + scoop, deck(z + depth), v),
        z + v * depth,
      ]);
      matte.box(0, y + scoop / 2, z, 0.51, scoop, 0.014, trim);
    }
  }
  matte.box(0, 0.397, -l - 0.041, 0.369, 0.186, 0.042, trim);
  root.add(registration(id, number, -l - 0.063, 0.397));

  const lampY = tail - 0.156;
  const circular = rounded || id === 2 || id === 3;
  const lampOffset = w - 0.276;
  const rearPanel = id === 2 || id === 4 ? color : 0x15131d;
  panel(body, 1, 0, lampY, 1.515, 0.248, rearPanel, 0.014);
  panel(matte, 1, 0, lampY - 0.136, 1.44, 0.016, trim, 0.022);
  if (!circular) {
    panel(lamps, 1, 0, lampY + 0.03, 1.395, 0.056, panda ? 0x7b1420 : 0x861723, 0.02);
    panel(matte, 1, 0, lampY - 0.038, 1.446, 0.061, trim, 0.021);
  }
  for (const s of sides) {
    if (circular) {
      const radius = rounded ? 0.094 : id === 2 ? 0.109 : 0.084;
      for (const x of [lampOffset - 0.139, lampOffset + 0.101]) {
        const ring = (target: Surface, r1: number, r2: number, shade: number, depth: number) => {
          target.grid(28, 1, shade, [0, 0, 1], (u, v) => {
            const k = mix(r1, r2, v);
            const a = s * x + k * Math.cos(tau * u);
            return [a, lampY + k * Math.sin(tau * u), edgeZ(a, 1) + depth];
          });
        };
        ring(matte, radius + 0.012, 0, trim, 0.024);
        ring(brakes, radius, radius * 0.62, red, 0.03);
        ring(lamps, radius * 0.62, 0, 0x9d0810, 0.033);
        ring(brakes, radius * 0.934, radius * 0.867, 0xff9986, 0.036);
        ring(brakes, radius * 0.415, radius * 0.278, 0xf73b24, 0.036);
      }
      panel(lamps, 1, s * 0.546, lampY - 0.171, 0.216, 0.036, amber, 0.028);
      panel(matte, 1, s * 0.546, lampY - 0.174, 0.252, 0.058, trim, 0.024);
    } else {
      const x = s * (lampOffset - 0.019);
      const upper = lampY + 0.051,
        lower = lampY - 0.052;
      panel(matte, 1, x, lampY, 0.497, 0.227, trim, 0.024);
      panel(brakes, 1, x, upper, 0.463, 0.084, red, 0.029);
      panel(brakes, 1, x, upper + 0.002, 0.43, 0.019, 0xff877a, 0.032);
      panel(brakes, 1, x, lower, 0.452, 0.08, panda ? 0xd6151e : 0xf52519, 0.029);
      panel(lamps, 1, x + s * 0.146, lower, 0.153, 0.078, amber, 0.032);
      panel(lamps, 1, x - s * 0.171, lower, 0.097, 0.07, 0xd9e0df, 0.032);
      panel(matte, 1, x + s * 0.056, lampY, 0.012, 0.187, trim, 0.035);
      for (let i = 0; i < 8; i++) panel(lamps, 1, x - 0.21 + 0.06 * i, upper, 0.006, 0.078, 0xff5545, 0.035);
    }
    panel(matte, 1, s * 0.602, 0.306, 0.176, 0.059, trim, 0.025);
    panel(lamps, 1, s * 0.602, 0.306, 0.149, 0.033, 0xad1721, 0.032);
  }
  const plateY = panda || rounded || id === 3 ? 0.432 : lampY - 0.016;
  matte.box(0, plateY, l + 0.017, 0.436, 0.22, 0.05, trim);
  matte.box(0, plateY, l + 0.052, 0.366, 0.192, 0.023, steel);
  root.add(registration(id, number, l + 0.066, plateY));
  if (plateY < 0.55) {
    matte.box(0, lampY - 0.016, l + 0.025, 0.357, 0.071, 0.014, trim);
    for (let i = 0; i < 4; i++) {
      const x = -0.071 + i * 0.044;
      matte.tube(
        [x, lampY - 0.035, l + 0.039],
        [x + 0.028, lampY + 0.003, l + 0.039],
        0.009,
        i === 3 ? 0xa9211a : metal,
        5,
      );
    }
  }
  const exhaustX = id === 1 || id === 3 ? 0.544 : -0.487;
  const pipes = id === 2 || id === 4 ? [0] : [-0.051, 0.051];
  for (const dx of pipes) {
    const x = exhaustX + dx;
    const radius = pipes.length > 1 ? 0.047 : 0.069;
    matte.tube([x, 0.155, l - 0.31], [x, 0.155, l + 0.066], radius, metal, 16);
    matte.tube([x, 0.155, l + 0.066], [x, 0.155, l + 0.07], radius * 0.827, 0x040509, 16);
  }
  if (id === 0 || id === 3 || id === 5) {
    const wingDepth = panda ? 0.106 : 0.187;
    body.box(0, tail + 0.004, l - 0.081, 1.458, 0.058, wingDepth, color);
    matte.box(0, tail - 0.023, l - 0.005, 1.407, 0.019, 0.031, trim);
  } else {
    const height = id === 4 ? 0.337 : rounded ? 0.21 : 0.154;
    const wingColor = id === 4 ? trim : color;
    for (const s of sides) {
      const base = s * (w - 0.24),
        tip = s * (w - 0.153);
      const mount = (u: number, v: number, edge: number): Point => [
        mix(base, tip, v) + edge * 0.028,
        tail - 0.03 + v * (height + 0.063),
        l - 0.37 + 0.18 * u + 0.141 * v,
      ];
      for (const edge of sides) {
        body.grid(1, 1, color, [edge, 0, 0], (u, v) => mount(u, v, edge));
        body.grid(1, 1, color, [0, 0, edge], (u, v) => mount(edge > 0 ? 1 : 0, v, 2 * u - 1));
      }
    }
    const wing = (u: number, v: number, e: number): Point => [
      (u - 0.5) * (model.w - 0.175),
      tail + height + v * 0.034 + 0.016 * Math.cos(tau * u) + e * 0.023,
      l - 0.212 + v * 0.2 - 0.03 * Math.cos(tau * u),
    ];
    for (const edge of sides) {
      body.grid(14, 2, wingColor, [0, edge, 0], (u, v) => wing(u, v, edge));
      body.grid(14, 1, wingColor, [0, 0, edge], (u, v) => wing(u, edge > 0 ? 1 : 0, v * 2 - 1));
      body.grid(2, 1, wingColor, [edge, 0, 0], (u, v) => wing(edge > 0 ? 1 : 0, u, v * 2 - 1));
    }
    brakes.box(0, tail + height + 0.02, l + 0.022, 0.387, 0.021, 0.013, red);
  }
  if (rounded) {
    // FD 輪廓在車頂、前後葉子板與保險桿收窄，保留輪拱與車輪位置。
    for (const target of [body, matte, lamps, brakes, glass]) {
      target.transform((x, y, z) => {
        const side = (x / w) ** 2;
        const bottom = clamp((0.44 - y) / 0.26);
        const tips = clamp((Math.abs(z) - 1.56) / 0.66);
        const archHeight = clamp((y - 0.683) / 0.57);
        const roof = clamp((y - 0.86) / 0.41) * clamp((1.68 - Math.abs(z)) / 0.7);
        const outer = clamp((Math.abs(x) - 0.124) / 0.7);
        return [
          x * (1 - 0.078 * tips * bottom - 0.035 * roof),
          y -
            0.066 * side * tips ** 2 * clamp((y - 0.32) / 0.42) -
            0.022 * side * archHeight -
            0.058 * roof * (z - 0.43) ** 2,
          z - Math.sign(z) * 0.089 * tips ** 2 * outer ** 2,
        ];
      });
    }
  }

  const brakeLight = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  brakeLight.color.setRGB(0.72, 0.48, 0.4);
  const finish = finishes(root, trackId, reflections);
  const pools = lightPools(l, w, lampOffset);
  root.add(
    body.mesh(finish.paint),
    glass.mesh(finish.glass),
    matte.mesh(new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 24 })),
    lamps.mesh(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    brakes.mesh(brakeLight),
    pools,
    lensGlow(headCenter, [lampOffset, lampY, l + 0.043], pools.material.uniforms['brake']),
  );
  const tire = wheel(id, r, spokes);
  const wheels: T.Mesh[] = [];
  const steering: T.Group[] = [];
  for (const axle of [front, rear]) {
    for (const s of sides) {
      const carrier = new T.Group();
      const mesh = tire.clone();
      mesh.scale.x = s;
      carrier.position.set(s * (w - (panda ? 0.119 : 0.129)), r, axle);
      carrier.add(mesh);
      wheels.push(mesh);
      if (axle === front) steering.push(carrier);
      root.add(carrier);
    }
  }
  function update(speed: number, steer: number, brake: boolean, dt: number) {
    if (reflections) finish.travel.value = (finish.travel.value + (speed * dt) / 104) % 1;
    const angle = (-steer * 0.42) / (1 + Math.abs(speed) * 0.028);
    for (const hub of steering) hub.rotation.y = angle;
    for (const rim of wheels) rim.rotation.x = (rim.rotation.x - (speed * dt) / r) % tau;
    if (brake) brakeLight.color.setRGB(2.1, 1.7, 1.45);
    else brakeLight.color.setRGB(0.72, 0.48, 0.4);
    pools.material.uniforms['brake'].value = brake ? 1 : 0;
  }
  return { root, update };
}
