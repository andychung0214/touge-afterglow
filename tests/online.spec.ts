import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    observedOpponentSpeed?: number;
  }
}

test.use({ viewport: { width: 960, height: 540 } });

async function enterLobby(page: Page) {
  await page.getByRole('button', { name: '進入房間' }).click();
  await page.getByRole('button', { name: '手動連線' }).click();
}

test('從主選單手動配對，兩端進入同一場比賽並在對手離線後返回選車畫面', async ({ page: host, context }) => {
  test.setTimeout(90_000);
  const guest = await context.newPage();
  const pages = [host, guest];
  const errors: string[] = [];
  await context.addInitScript(() => {
    // 僅停用外部 STUN 查詢。從訪客收到的實際封包確認倒數後的油門操作已傳到另一端。
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor() {
        super({ iceServers: [] });
        this.addEventListener('datachannel', ({ channel }) => {
          channel.addEventListener('message', ({ data }) => {
            const packet = JSON.parse(data);
            if (packet.kind === 'state') window.observedOpponentSpeed = packet.value.speed;
          });
        });
      }
    };
  });
  await Promise.all(
    pages.map(async (page) => {
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('/');
      await page.getByRole('button', { name: /連線競技/ }).click();
      await expect(page.getByRole('heading', { name: '好友房間' })).toBeVisible();
    }),
  );

  await host.getByRole('button', { name: /赤城山/ }).click();
  await guest.getByRole('button', { name: /AE86/ }).click();
  await guest.getByRole('button', { name: '下一輛' }).click();
  await guest.getByRole('button', { name: '選用車輛' }).click();
  await Promise.all(pages.map(enterLobby));
  await host.getByRole('button', { name: '產生邀請碼' }).click();
  const offer = await host.getByLabel('本機連線碼').inputValue();
  await guest.getByPlaceholder('貼上房主的邀請碼').fill(offer);
  await guest.getByRole('button', { name: '產生回覆碼' }).click();
  const answer = await guest.getByLabel('本機連線碼').inputValue();
  await host.getByPlaceholder('貼上對手的回覆碼').fill(answer);
  await host.getByRole('button', { name: '完成連線' }).click();

  for (const page of pages) {
    await expect(page.getByRole('heading', { name: '赤城山' })).toBeVisible({ timeout: 20_000 });
    const pairing = page === host ? /AE86\s+VS\s+FD3S/ : /FD3S\s+VS\s+AE86/;
    await expect(page.getByRole('heading', { name: pairing })).toBeVisible();
  }
  await expect(guest.getByRole('button', { name: '開始比賽' })).toHaveCount(0);
  await host.getByRole('button', { name: '開始比賽' }).click();
  await Promise.all(
    pages.map(async (page) => {
      await expect(page.getByLabel('賽車儀表及路線圖')).toBeVisible({ timeout: 45_000 });
      await expect(page.getByRole('button', { name: '切換視角' })).toBeVisible();
    }),
  );
  await host.bringToFront();
  await host.keyboard.down('w');
  await expect
    .poll(() => guest.evaluate(() => window.observedOpponentSpeed ?? 0), { timeout: 20_000 })
    .toBeGreaterThan(1);
  await host.keyboard.up('w');
  await host.getByRole('button', { name: '暫停' }).click();
  await expect(host.getByRole('heading', { name: /比賽進行中/ })).toBeVisible();
  await expect(host.getByRole('button', { name: '重新開始' })).toHaveCount(0);
  await host.getByRole('button', { name: '離開比賽' }).click();
  await expect(guest.getByRole('status')).toContainText(/對手已離開|連線中斷/, { timeout: 20_000 });
  for (const page of pages) {
    await expect(page.getByRole('button', { name: '進入房間' })).toBeVisible();
    await expect(page.getByLabel('賽車儀表及路線圖')).toBeHidden();
  }
  expect(errors).toEqual([]);
});
