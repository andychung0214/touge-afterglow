import { expect, test, type Page } from '@playwright/test';
import { buildSync } from 'esbuild';
import type { RaceLink, RaceSetup, RaceState } from '../src/app/game/network';

declare global {
  interface Window {
    raceNetwork: typeof import('../src/app/game/network');
    link: RaceLink;
    releaseTrack?: () => void;
    countdown?: number;
    received: RaceState[];
    issue?: string;
  }
}

async function openDriver(page: Page, script: string, setup: RaceSetup) {
  await page.route('**/network-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>WebRTC</title>',
    }),
  );
  await page.goto('/network-test');
  await page.addScriptTag({ content: script });
  await page.evaluate((setup) => {
    // 保留真實的 WebRTC 通道，只停用外部 STUN 查詢。
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor() {
        super({ iceServers: [] });
      }
    };
    window.received = [];
    window.link = new window.raceNetwork.RaceLink(setup, {
      change: () => {},
      prepare: () =>
        new Promise((resolve) => {
          window.releaseTrack = resolve;
        }),
      start: (seconds) => {
        window.countdown = seconds;
      },
      state: (state) => window.received.push(state),
      error: (text) => {
        window.issue = text;
      },
    });
  }, setup);
}

test('手動連線會等候雙方載入賽道、交換車況並偵測離線', async ({ page: host, context }) => {
  const script = buildSync({
    entryPoints: ['src/app/game/network.ts'],
    bundle: true,
    format: 'iife',
    globalName: 'raceNetwork',
    write: false,
  }).outputFiles[0].text;
  const guest = await context.newPage();
  await Promise.all([
    openDriver(host, script, { car: 1, track: 3, paint: '#ffee00' }),
    openDriver(guest, script, { car: 0, track: 4 }),
  ]);

  const offer = await host.evaluate(async () => {
    await window.link.offer();
    return window.link.signal;
  });
  expect(offer).toMatch(/^TA1\.O\./);
  const answer = await guest.evaluate(async (code) => {
    await window.link.answer(code);
    return window.link.signal;
  }, offer);
  expect(answer).toMatch(/^TA1\.A\./);
  await host.evaluate(() => window.link.accept('invalid'));
  expect(await host.evaluate(() => window.issue)).toContain('回覆碼無效');
  await host.evaluate((code) => {
    window.issue = undefined;
    return window.link.accept(code);
  }, answer);
  for (const page of [host, guest]) await page.waitForFunction(() => window.link.ready);
  expect(await guest.evaluate(() => window.link.remote)).toEqual({ car: 1, track: 3, paint: '#ffee00' });
  expect(await host.evaluate(() => window.link.remote?.car)).toBe(0);

  await host.evaluate(() => {
    window.link.begin();
    window.releaseTrack!();
  });
  await guest.waitForFunction(() => !!window.releaseTrack);
  expect(await host.evaluate(() => window.countdown)).toBeUndefined();
  await guest.evaluate(() => window.releaseTrack!());
  for (const page of [host, guest]) {
    await page.waitForFunction(() => !!window.countdown);
    const seconds = await page.evaluate(() => window.countdown);
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(3);
  }

  const frame = { distance: 900, offset: 1, speed: 50, yaw: 0.2, steer: 0.4, brake: false, drift: true };
  await host.evaluate((state) => {
    window.link.send(state);
    window.link.send({ ...state, distance: 901, finish: 31.25 });
  }, frame);
  await guest.evaluate((state) => window.link.send({ ...state, offset: -2 }), frame);
  await guest.waitForFunction(() => window.received.length === 2);
  await host.waitForFunction(() => window.received.length === 1);
  expect(await guest.evaluate(() => window.received)).toEqual([
    frame,
    { ...frame, distance: 901, finish: 31.25 },
  ]);
  expect(await host.evaluate(() => window.received[0].offset)).toBe(-2);
  await guest.evaluate(() => window.link.close());
  await host.waitForFunction(() => !!window.issue);
  expect(await host.evaluate(() => window.issue)).toContain('離開');
  expect(await host.evaluate(() => window.link.remote)).toBeNull();
});
