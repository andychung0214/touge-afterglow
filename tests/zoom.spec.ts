import { expect, test, type CDPSession, type Page } from '@playwright/test';

const landscape = { width: 844, height: 390 };
test.use({ viewport: landscape, isMobile: true, hasTouch: true });

async function pinchOut(cdp: CDPSession) {
  const fingers = (span: number) => [
    { id: 1, x: 535 - span, y: 170 },
    { id: 2, x: 535 + span, y: 170 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(40) });
  for (let span = 53; span <= 144; span += 13) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(span) });
  }
  await lift(cdp);
}

async function lift(cdp: CDPSession) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function press(page: Page, cdp: CDPSession, ...names: string[]) {
  const buttons = names.map((name) => page.getByRole('button', { name, exact: true }));
  const touchPoints = await Promise.all(
    buttons.map((button, id) =>
      button.evaluate((el, id) => {
        const box = el.getBoundingClientRect();
        const v = window.visualViewport!;
        return {
          id,
          x: box.left + box.width / 2 - v.offsetLeft,
          y: box.top + box.height / 2 - v.offsetTop,
        };
      }, id),
    ),
  );
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  for (const button of buttons) await expect(button).toHaveClass(/pushed/);
}

async function checkRaceBounds(page: Page, scale: number) {
  // 一般可見性檢查只比對版面大小，必須另檢查手機放大後實際看得到的範圍。
  await expect
    .poll(
      () =>
        page.evaluate((expected) => {
          const v = window.visualViewport!;
          const problems: string[] = [];
          if (Math.abs(v.scale - expected) > 0.02) problems.push('縮放倍率 ' + v.scale);
          const buttons = document.querySelectorAll('.touch button, .race-tools button');
          if (buttons.length !== 7) problems.push('操作鍵數量 ' + buttons.length);
          for (const el of buttons) {
            const box = el.getBoundingClientRect();
            const x = box.left - v.offsetLeft;
            const y = box.top - v.offsetTop;
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            if (
              x < -1 ||
              y < -1 ||
              x + box.width > v.width + 1 ||
              y + box.height > v.height + 1 ||
              Math.min(box.width, box.height) * v.scale < 30 ||
              !el.contains(hit)
            ) {
              problems.push(el.getAttribute('aria-label') || el.textContent!.trim());
            }
          }
          for (const name of ['world', 'hud']) {
            const box = document.querySelector('canvas.' + name)!.getBoundingClientRect();
            const deltas = [
              box.left - v.offsetLeft,
              box.top - v.offsetTop,
              box.width - v.width,
              box.height - v.height,
            ];
            if (deltas.some((n) => Math.abs(n) > 1.5)) problems.push(name);
          }
          return problems;
        }, scale),
      { timeout: 10_000 },
    )
    .toEqual([]);
}

test('手機比賽中防止誤觸放大，強制縮放、平移及旋轉後仍可操作，離場後恢復選單縮放', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', '使用 Chromium 的觸控及縮放模擬。');
  test.setTimeout(100_000);
  const cdp = await context.newCDPSession(page);
  await page.goto('/');
  await page.getByRole('button', { name: /計時挑戰/ }).tap();
  await page.getByRole('button', { name: '開始比賽' }).tap();
  await expect(page.getByRole('button', { name: '油門' })).toBeVisible({ timeout: 30_000 });
  await checkRaceBounds(page, 1);
  await pinchOut(cdp);
  await checkRaceBounds(page, 1);

  // 直接改變瀏覽器倍率，重現瀏覽器忽略網頁手勢限制的情況。
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await checkRaceBounds(page, 2);
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseWheel',
    x: 105,
    y: 84,
    deltaX: 56,
    deltaY: 38,
  });
  await expect.poll(() => page.evaluate(() => window.visualViewport!.offsetLeft)).toBeGreaterThan(0);
  await checkRaceBounds(page, 2);

  // 直接讀取儀表繪出的速度，確認兩指同時操控時，車速會隨踏板變化。
  const speed = await page.evaluateHandle(() => {
    const ctx = document.querySelector<HTMLCanvasElement>('canvas.hud')!.getContext('2d')!;
    const draw = ctx.fillText.bind(ctx);
    let previous = '';
    let kph = NaN;
    ctx.fillText = (value, ...args) => {
      if (value === 'KM/H') kph = Number(previous);
      previous = value;
      draw(value, ...args);
    };
    return () => kph;
  });
  const readSpeed = () => speed.evaluate((read) => read());
  await press(page, cdp, '油門', '‹');
  await expect.poll(readSpeed, { timeout: 20_000 }).toBeGreaterThan(6);
  await lift(cdp);
  await expect(page.locator('.touch .pushed')).toHaveCount(0);
  await press(page, cdp, '煞車');
  await expect.poll(readSpeed, { timeout: 10_000 }).toBe(0);
  await lift(cdp);
  await expect(page.locator('.touch .pushed')).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await checkRaceBounds(page, 2);
  await page.setViewportSize(landscape);
  await checkRaceBounds(page, 2);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await checkRaceBounds(page, 1);
  await press(page, cdp, '油門', '›');
  await expect.poll(readSpeed, { timeout: 10_000 }).toBeGreaterThan(6);
  await lift(cdp);
  await page.getByRole('button', { name: '暫停' }).tap();
  await page.getByRole('button', { name: '離開比賽' }).tap();
  await page.getByRole('button', { name: '返回', exact: true }).tap();
  await expect(page.getByRole('navigation', { name: '遊戲模式' })).toBeVisible();
  await pinchOut(cdp);
  await expect.poll(() => page.evaluate(() => window.visualViewport!.scale)).toBeGreaterThan(1.15);
});
