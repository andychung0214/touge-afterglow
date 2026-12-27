import { expect, test } from '@playwright/test';

test('場景偏好可儲存，經典模式不下載貼圖，寫實材質失敗時仍能起跑', async ({ page }) => {
  test.setTimeout(85000);
  const requested: string[] = [];
  await page.route('**/detail/*.webp', async (route) => {
    requested.push(new URL(route.request().url()).pathname);
    await route.abort();
  });
  const tap = async (name: string | RegExp) => page.getByRole('button', { name }).first().click();
  await page.goto('/');
  await tap('設定');
  await tap('經典');
  await page.reload();
  await tap('設定');
  await expect(page.getByRole('button', { name: '經典' })).toHaveClass(/chosen/);
  await tap('關閉');
  await tap(/計時挑戰/);
  await tap('開始比賽');
  await tap('暫停');
  expect(requested).toHaveLength(0);
  await tap('離開比賽');
  await tap('設定');
  await tap('寫實');
  await tap('關閉');
  await tap(/妙義山/);
  await tap('開始比賽');
  await expect(page.locator('.race-tools')).toBeVisible({ timeout: 30000 });
  expect(requested).toContain('/detail/sky-night.webp');
  expect(requested.some((url) => url.includes('sky-dusk') || url.includes('sky-day'))).toBe(false);
  await tap('暫停');
  await expect(page.getByRole('button', { name: '繼續比賽' })).toBeVisible();
});
