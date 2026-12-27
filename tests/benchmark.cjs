const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const esbuild = require('esbuild');
const { chromium } = require('playwright');
const env = process.env;
const base = '5319289691b685af34be05ffe2bde57eea96693d';
// 直接讀取舊版的遊戲模組，兩版共用瀏覽器、函式庫、字型及軌跡。
const height = Number(process.argv[2] ?? 1080);
if (![540, 720, 1080].includes(height)) throw Error('請指定 540、720 或 1080。');
const config = { width: (height / 9) * 16, height, frames: 180, warmup: 12, start: 720, dpr: 1 };
const executablePath = env.CHROMIUM_PATH;
const html =
  '<!doctype html><meta charset=utf-8><style>' +
  '@font-face{font-family:"Barlow Condensed";font-weight:700;font-style:italic;src:url(/barlow.woff2)}' +
  '@font-face{font-family:Orbitron;font-weight:900;src:url(/orbitron.woff2)}' +
  '*{margin:0}html,body{width:100%;height:100%;background:#070d19;overflow:hidden}' +
  'canvas{position:absolute;inset:0;width:100%;height:100%}</style>' +
  '<canvas id="game"></canvas><canvas id="hud"></canvas>';
const fonts = {
  '/barlow.woff2': 'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-italic.woff2',
  '/orbitron.woff2': 'node_modules/@fontsource/orbitron/files/orbitron-latin-900-normal.woff2',
};

async function bundle(label) {
  const plugins =
    label === 'baseline'
      ? [
          {
            name: 'pinned-git',
            setup(build) {
              build.onLoad({ filter: /[\\/]src[\\/]app[\\/]game[\\/].*\.ts$/ }, (args) => ({
                loader: 'ts',
                contents: execFileSync(
                  'git',
                  ['show', base + ':' + path.relative(process.cwd(), args.path).replaceAll('\\', '/')],
                  { encoding: 'utf8' },
                ),
              }));
            },
          },
        ]
      : [];
  const prepare =
    label === 'current'
      ? 'export { prepare } from "./src/app/game/detail";'
      : 'export const prepare = async () => undefined;';
  const result = await esbuild.build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'ts',
      contents: [
        'export { Stage, RoadView } from "./src/app/game/render";',
        'export { Driver, stock } from "./src/app/game/drive";',
        'export { tracks } from "./src/app/game/track";',
        prepare,
      ].join('\n'),
    },
    plugins,
    format: 'iife',
    platform: 'browser',
    target: 'chrome140',
    globalName: 'Game',
    write: false,
    bundle: true,
    minify: true,
  });
  return result.outputFiles[0].text;
}

async function measure(label, source, iteration) {
  const args = process.platform === 'win32' ? ['--use-angle=d3d11'] : [];
  const browser = await chromium.launch({ executablePath, headless: true, args });
  try {
    const page = await browser.newPage({
      viewport: { width: config.width, height: config.height },
      deviceScaleFactor: config.dpr,
    });
    const errors = [];
    const assets = [];
    let assetBytes = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 500));
    });
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://127.0.0.1:46331') return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
      if (url.pathname in fonts) return route.fulfill({ path: fonts[url.pathname] });
      const dir = path.resolve('public');
      const file = path.resolve(dir, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(dir + path.sep) || !fs.existsSync(file)) {
        errors.push('Missing asset: ' + url.pathname);
        return route.fulfill({ status: 404, body: 'Missing asset' });
      }
      assets.push(url.pathname);
      assetBytes += fs.statSync(file).size;
      return route.fulfill({ path: file });
    });
    await page.goto('http://127.0.0.1:46331/');
    await page.evaluate(async () => {
      await Promise.all([
        document.fonts.load('italic 700 16px "Barlow Condensed"'),
        document.fonts.load('900 16px Orbitron'),
      ]);
      let seed = 1337;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    });
    await page.addScriptTag({ content: source });
    const stats = await page.evaluate(async (cfg) => {
      const { Stage, RoadView, Driver, stock, tracks, prepare } = window.Game;
      const player = new Driver(stock(0), -1.7);
      const rival = new Driver(stock(5), 1.6);
      const canvas = document.querySelector('#game'),
        hud = document.querySelector('#hud');
      const now = () => performance.now();
      const next = () => new Promise((resolve) => requestAnimationFrame(() => resolve(now())));
      const percentile = (a, p) =>
        a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
      const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
      const round = (n) => Math.round(n * 100) / 100;
      const t0 = now();
      const stage = new Stage(canvas);
      const t1 = now();
      const textureSet = await prepare(tracks[0]);
      const t2 = now();
      const view = new RoadView(
        stage,
        hud,
        tracks[0],
        'story',
        [player, rival],
        1080,
        false,
        undefined,
        textureSet,
      );
      const t3 = now();
      const renderer = stage.renderer;
      const gl = renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const device = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      const pixels = new Uint8Array(4);
      // 只在計時邊界讀取一個像素，確認 GPU 完成繪製。
      const sync = () => gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const render = (frame) => {
        const d = cfg.start + frame;
        for (const [car, offset] of [
          [player, 0],
          [rival, 16],
        ]) {
          car.distance = d + offset;
          car.speed = 30;
          car.steer = Math.max(-1, Math.min(1, tracks[0].sample(car.distance).curve * 32));
          car.yaw = car.steer * 0.035;
        }
        view.render(1 / 30, d / 30, [false, false], false);
      };
      const t4 = now();
      render(-cfg.warmup - 1);
      const submitted = now();
      sync();
      const first = now();
      for (let i = -cfg.warmup; i < 0; i++) {
        await next();
        render(i);
      }
      sync();
      const intervals = [],
        calls = [],
        tris = [],
        cpu = [];
      let start = await next(),
        last = start;
      for (let frame = 0; frame < cfg.frames; frame++) {
        const pre = now();
        render(frame);
        cpu.push(now() - pre);
        calls.push(renderer.info.render.calls);
        tris.push(renderer.info.render.triangles);
        if (frame === cfg.frames - 1) sync();
        const timestamp = await next();
        intervals.push(timestamp - last);
        last = timestamp;
      }
      if (gl.isContextLost() || !Math.min(...calls) || gl.getError() !== gl.NO_ERROR)
        throw Error('Invalid WebGL run');
      const stats = {
        gpu: device,
        detailPrepared: !!textureSet,
        antialias: gl.getContextAttributes().antialias,
        scenePx: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        hudPx: [hud.width, hud.height],
        initMs: {
          context: round(t1 - t0),
          assets: round(t2 - t1),
          road: round(t3 - t2),
          submitFirst: round(submitted - t4),
          gpuDrainFirst: round(first - submitted),
          total: round(first - t0),
        },
        fps: round((cfg.frames * 1000) / (last - start)),
        frameMs: {
          mean: round(avg(intervals)),
          p50: round(percentile(intervals, 0.5)),
          p95: round(percentile(intervals, 0.95)),
        },
        cpuSubmitMs: { mean: round(avg(cpu)), p50: round(percentile(cpu, 0.5)) },
        drawCalls: { avg: round(avg(calls)), min: Math.min(...calls), max: Math.max(...calls) },
        triangles: { avg: round(avg(tris)), min: Math.min(...tris), max: Math.max(...tris) },
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        shaders: renderer.info.programs.length,
      };
      window.benchCleanup = () => {
        view.dispose();
        renderer.dispose();
      };
      return stats;
    }, config);
    await page.evaluate(() => window.benchCleanup());
    if (label === 'current' && (!stats.detailPrepared || !assets.length))
      errors.push('prepare() did not return a loaded texture set');
    if (errors.length) throw Error(errors.join('\n'));
    return { label, iteration, browser: browser.version(), assetBytes, assets, ...stats };
  } finally {
    await browser.close();
  }
}
(async () => {
  const labels = ['baseline', 'current'];
  const sources = new Map();
  for (const label of labels) sources.set(label, await bundle(label));
  console.log(JSON.stringify({ pinned: base, ...config }));
  const results = [];
  for (let i = 1; i <= 3; i++) {
    for (const label of i % 2 ? labels : [...labels].reverse()) {
      const result = await measure(label, sources.get(label), i);
      results.push(result);
      console.log(JSON.stringify(result));
    }
  }
  for (const label of labels) {
    const runs = results.filter((r) => r.label === label);
    const median = (vals) => {
      vals.sort((a, b) => a - b);
      return (vals[Math.floor((vals.length - 1) / 2)] + vals[Math.floor(vals.length / 2)]) / 2;
    };
    console.log(
      JSON.stringify({
        label,
        count: runs.length,
        medianFps: median(runs.map((x) => x.fps)),
        medianInitMs: median(runs.map((x) => x.initMs.total)),
        medianP95Ms: median(runs.map((x) => x.frameMs.p95)),
        medianCpuSubmitMs: median(runs.map((x) => x.cpuSubmitMs.mean)),
      }),
    );
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
