import { FrameBudget } from '../src/app/game/frame-budget';
import { useDetail } from '../src/app/game/detail';

function run(budget: FrameBudget, hz: number, seconds: number) {
  for (let i = 0; i < hz * seconds; i++) budget.sample(1 / hz);
}
test('穩定時不降低解析度，單次停頓和暫停不影響統計', () => {
  const budget = new FrameBudget();
  run(budget, 60, 5);
  budget.sample(0.25);
  budget.sample(3);
  run(budget, 25, 1);
  run(budget, 60, 4);
  expect(budget.scale).toBe(1);
});
test('持續低幀率才降低解析度，需長時間穩定才逐階恢復', () => {
  const budget = new FrameBudget();
  run(budget, 25, 2);
  expect(budget.scale).toBe(0.85);
  run(budget, 25, 10);
  expect(budget.scale).toBe(0.56);
  run(budget, 50, 20);
  expect(budget.scale).toBe(0.56);
  run(budget, 60, 8);
  expect(budget.scale).toBe(0.7);
  run(budget, 60, 20);
  expect(budget.scale).toBe(1);
});
test('自動模式尊重省流量偏好及低記憶體裝置，手動選項優先', () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    const device = { connection: { saveData: true }, deviceMemory: 8 };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: device });
    expect(useDetail('auto')).toBe(false);
    expect(useDetail('detail')).toBe(true);
    device.connection.saveData = false;
    expect(useDetail('auto')).toBe(true);
    expect(useDetail('classic')).toBe(false);
    device.deviceMemory = 2;
    expect(useDetail('auto')).toBe(false);
  } finally {
    if (prior) Object.defineProperty(globalThis, 'navigator', prior);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});
