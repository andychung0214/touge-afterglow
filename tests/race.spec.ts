import { expect, test } from '@playwright/test';

test('車庫保存改裝、計時賽選路、操作說明與靜音', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '操作說明' }).click();
  await expect(page.getByText('手煞車甩尾')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '靜音' }).click();
  await page.getByRole('button', { name: '車庫' }).click();
  await page.getByRole('button', { name: '下一輛' }).click();
  await page.getByRole('button', { name: '二階' }).click();
  await page.getByRole('button', { name: '群青' }).click();
  await page.getByRole('button', { name: '選用車輛' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '開啟音效' })).toBeVisible();
  await page.getByRole('button', { name: /計時挑戰/ }).click();
  await expect(page.locator('.road')).toHaveCount(6);
  await page.getByRole('button', { name: /伊呂波坂/ }).click();
  await expect(page.locator('h3')).toHaveText('伊呂波坂');
  await page.getByRole('button', { name: /FD3S/ }).click();
  await expect(page.getByRole('button', { name: '二階' })).toHaveClass(/chosen/);
  await expect(page.getByRole('button', { name: '群青' })).toHaveClass(/picked/);
});

test('全高清起跑、視角切換、暫停及雙人分割畫面', async ({ page }) => {
  const issues: string[] = [];
  page.on('pageerror', (e) => issues.push(e.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /赤城山/ })).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('賽車儀表及路線圖')).toBeVisible({ timeout: 30000 });
  const world = page.locator('canvas.world');
  await expect(world).toHaveAttribute('width', '1920');
  await expect(world).toHaveAttribute('height', '1080');
  await page.keyboard.down('w');
  await expect(page.locator('.countdown')).toHaveText('GO!', { timeout: 20000 });
  await page.keyboard.press('c');
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '離開比賽' }).click();
  await page.getByRole('button', { name: '返回' }).click();
  await page.setViewportSize({ width: 900, height: 500 });
  await page.getByRole('button', { name: /雙人對戰/ }).click();
  await expect(page.locator('.choose-car')).toHaveCount(2);
  await page.getByRole('button', { name: '開始比賽' }).click();
  await page.getByRole('button', { name: '切換 P2 視角' }).click({ timeout: 20000 });
  await page.keyboard.press('p');
  await page.getByRole('button', { name: '繼續比賽' }).click();
  expect(issues).toEqual([]);
});

test('手機直向選單、橫向操作鍵與車庫', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.goto('/');
  for (const el of await page.locator('.mode, .more button, .tools button').all())
    await expect(el).toBeInViewport({ ratio: 0.99 });
  await page.getByRole('button', { name: /計時挑戰/ }).tap();
  await page.getByRole('button', { name: /AE86/ }).tap();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.getByRole('button', { name: '下一輛' }).tap();
  await page.locator('main').evaluate((m) => (m.scrollTop = m.scrollHeight));
  const preview = await page.locator('.garage-view').boundingBox();
  const settings = await page.locator('.tune').boundingBox();
  expect(preview!.y).toBeLessThan(0);
  expect(preview!.y + preview!.height).toBeLessThan(settings!.y);
  await page.getByRole('button', { name: '群青' }).tap();
  await page.getByRole('button', { name: '選用車輛' }).tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: '開始比賽' }).tap();
  await expect(page.getByRole('button', { name: '油門' })).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: '甩尾' }).tap();
  await page.getByRole('button', { name: '暫停' }).tap();
  await expect(page.getByRole('button', { name: '離開比賽' })).toBeVisible();
  await page.close();
});
