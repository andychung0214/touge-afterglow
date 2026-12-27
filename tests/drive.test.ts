import { chapters, clock, contact, Driver, fleet, type Input, specs, stock } from '../src/app/game/drive';
import { type Track, tracks } from '../src/app/game/track';

const hz = 120;
const dt = 1 / hz;
const gas: Input = { throttle: true, brake: false, handbrake: false, steer: 0 };
const haruna = tracks[0];

function advance(driver: Driver, frames: number, overrides: Partial<Input> = {}) {
  const input = { ...gas, ...overrides };
  for (let i = 0; i < frames; i++) driver.drive(haruna, input, dt);
}

describe('車輛與改裝', () => {
  test('六款原廠車各自保留性能，劇情對手均有可用車款', () => {
    expect(new Set(fleet.map((c) => c.id)).size).toBe(6);
    expect(chapters).toHaveLength(tracks.length);
    for (const chapter of chapters) expect(specs(stock(chapter.car))).toEqual(fleet[chapter.car]);
    const ae86 = new Driver(stock(0));
    const r32 = new Driver(stock(2));
    advance(ae86, hz * 2);
    advance(r32, hz * 2);
    expect(r32.kph).toBeGreaterThan(ae86.kph);
    expect(r32.car.slide).toBeLessThan(ae86.car.slide);
    expect(ae86.gear).toBeGreaterThan(1);
    expect(ae86.rpm).toBeGreaterThan(1000);
    expect(ae86.rpm).toBeLessThanOrEqual(8800);
  });

  test('引擎、輪胎與短齒比有不同取捨，改裝不會修改原廠資料', () => {
    const original = { ...fleet[0] };
    const engine = specs({ ...stock(), engine: 2 });
    const tires = specs({ ...stock(), tires: 2 });
    const gears = specs({ ...stock(), gears: 2 });
    expect(engine.power).toBeGreaterThan(original.power);
    expect(engine.top).toBeGreaterThan(original.top);
    expect(engine.grip).toBeLessThan(original.grip);
    expect(tires.grip).toBeGreaterThan(original.grip);
    expect(tires.slide).toBeLessThan(original.slide);
    expect(gears.accel).toBeGreaterThan(original.accel);
    expect(gears.top).toBeLessThan(original.top);
    expect(fleet[0]).toEqual(original);
  });
});

describe('甩尾、煞車與護欄', () => {
  test.each([-1, 1])('轉向 %i 搭配手煞車會側滑，回正後保留分數並中斷連段', (steer) => {
    const car = new Driver(stock());
    car.speed = 25;
    advance(car, 36, { steer, handbrake: true });
    expect(car.drift).toBe(true);
    expect(Math.sign(car.slip)).toBe(steer);
    expect(Math.sign(car.yaw)).toBe(steer);
    expect(car.chain).toBeGreaterThan(0);
    const score = car.points;
    advance(car, hz);
    expect(car.drift).toBe(false);
    expect(car.chain).toBe(0);
    expect(car.points).toBeGreaterThanOrEqual(score);
    expect(car.bestChain).toBeCloseTo(car.points, 5);
  });

  test('低速甩方向盤或直線拉手煞車均無甩尾分數', () => {
    const car = new Driver(stock());
    advance(car, 36, { steer: 1, handbrake: true });
    expect(car.points).toBe(0);
    const straight = new Driver(stock());
    straight.speed = 25;
    advance(straight, 36, { handbrake: true });
    expect(straight.points).toBe(0);
    expect(straight.drift).toBe(false);
  });

  test('煞停後持續踩煞車不會倒退', () => {
    const car = new Driver(stock());
    car.speed = 24;
    advance(car, hz * 2, { throttle: false, brake: true });
    expect(car.speed).toBe(0);
    const stopped = car.distance;
    advance(car, hz, { throttle: false, brake: true });
    expect(car.distance).toBe(stopped);
  });

  test('撞護欄減速、中斷連段，反向轉舵可駛離護欄', () => {
    const limit = haruna.width / 2 - 1.05;
    const car = new Driver(stock(), limit - 0.01);
    car.speed = 28;
    car.lateral = 4;
    car.chain = car.points = 150;
    advance(car, 1, { steer: 1 });
    expect(car.offset).toBeCloseTo(limit);
    expect(car.hit).toBeGreaterThan(0);
    expect(car.speed).toBeLessThan(28);
    expect(car.lateral).toBeLessThan(0);
    expect(car.chain).toBe(0);
    expect(car.points).toBe(150);
    advance(car, hz / 2, { steer: -1 });
    expect(car.hit).toBe(0);
    expect(car.offset).toBeLessThan(limit);
    expect(car.speed).toBeGreaterThan(0);
  });
});

describe('山道攻防', () => {
  test('跟車可獲得尾流加速，換線後恢復正常', () => {
    const leader = new Driver(stock(1));
    leader.distance = 12;
    const follower = new Driver(stock());
    const solo = new Driver(stock());
    solo.drive(haruna, gas, dt);
    follower.drive(haruna, gas, dt, leader);
    expect(follower.draft).toBeGreaterThan(0);
    expect(follower.speed).toBeGreaterThan(solo.speed);
    leader.offset = 3;
    follower.drive(haruna, gas, dt, leader);
    expect(follower.draft).toBe(0);
  });

  test('追撞限制後車速度與距離，前車保持行進', () => {
    const front = new Driver(stock());
    const back = new Driver(stock(2));
    front.distance = 100;
    back.distance = 96.2;
    front.speed = 20;
    back.speed = 30;
    contact(back, front, haruna.width);
    expect(front.distance).toBe(100);
    expect(front.speed).toBe(20);
    expect(front.distance - back.distance).toBeCloseTo(4.15);
    expect(back.speed).toBeLessThanOrEqual(front.speed);
  });

  test('並排碰撞後車身分開且留在路內，已完賽的車不再阻擋對手', () => {
    const left = new Driver(stock(), 4);
    const right = new Driver(stock(2), 4.4);
    contact(left, right, haruna.width);
    expect(right.offset - left.offset).toBeGreaterThanOrEqual(1.86);
    expect(right.offset).toBeLessThan(haruna.width / 2 - 1.05);
    expect(right.lateral).toBeGreaterThan(0);
    expect(left.lateral).toBeLessThan(0);
    right.finish = 175;
    left.offset = right.offset;
    contact(right, left, haruna.width);
    expect(left.offset).toBe(right.offset);
  });

  test('劇情對手遇到彎道主動減速，通過終點後停止更新', () => {
    const player = new Driver(stock());
    const opponent = new Driver(stock(chapters[0].car));
    opponent.speed = 34;
    opponent.distance = 805;
    opponent.rival(haruna, dt, 0, player);
    expect(opponent.brake).toBe(true);
    expect(opponent.speed).toBeLessThan(34);
    opponent.distance = haruna.length;
    opponent.finish = 230;
    opponent.rival(haruna, dt, 0, player);
    expect(opponent.distance).toBe(haruna.length);
  });
});

// 每 100 毫秒評估前方彎道，只模擬鍵盤的全油門、煞車與左右方向鍵。
function keyboardInput(car: Driver, track: Track): Input {
  let limit = 44;
  for (let ahead = 0; ahead <= 76; ahead += 4) {
    const bend = Math.abs(track.sample(car.distance + ahead).curve);
    limit = Math.min(limit, Math.sqrt(32 / Math.max(0.001, bend) + ahead * 20));
  }
  const curve = track.sample(car.distance + car.speed * 0.16).curve;
  const correction = 0.52 * curve * car.speed ** 2 - 4 * car.offset - 1.9 * car.lateral;
  return {
    throttle: car.speed < limit + 0.4,
    brake: car.speed > limit + 1,
    steer: Math.abs(correction) > 3 ? Math.sign(correction) : 0,
    handbrake: false,
  };
}

function timeTrial(track: Track) {
  const car = new Driver(stock());
  let input = gas;
  let maxOffset = 0;
  for (let frame = 0; frame < hz * 300 && !car.finish; frame++) {
    if (frame % (hz / 10) === 0) input = keyboardInput(car, track);
    car.drive(track, input, dt);
    maxOffset = Math.max(maxOffset, Math.abs(car.offset));
    if (car.distance >= track.length) car.finish = (frame + 1) * dt;
  }
  return { car, maxOffset };
}

describe('計時挑戰', () => {
  test.each(tracks)('$name 可用原廠 AE86 完賽，全程避開護欄', (track) => {
    const { car, maxOffset } = timeTrial(track);
    expect(car.finish).toBeLessThan(300);
    expect(car.distance).toBeGreaterThanOrEqual(track.length);
    expect(maxOffset).toBeLessThan(track.width / 2 - 1.05);
    expect(car.maxSpeed).toBeGreaterThan(100);
    const end = car.distance;
    car.drive(track, gas, dt);
    expect(car.distance).toBe(end);
  });

  test('相同時間步長與操作會產生相同成績', () => {
    const a = timeTrial(haruna);
    const b = timeTrial(haruna);
    expect(a.car.finish).toBe(b.car.finish);
    expect(a.car.distance).toBe(b.car.distance);
    expect(a.maxOffset).toBe(b.maxOffset);
    expect(clock(125.375)).toBe('02:05.375');
    expect(clock(-1)).toBe('00:00.000');
  });
});

test('榛名山劇情賽可用原廠 AE86 取勝，只踩油門沿護欄前進則落敗', () => {
  function race(steering: boolean) {
    const player = new Driver(stock(), -2);
    const rival = new Driver(stock(chapters[0].car), 2);
    let input = gas;
    for (let frame = 0; frame < hz * 300; frame++) {
      if (steering && frame % (hz / 10) === 0) input = keyboardInput(player, haruna);
      player.drive(haruna, input, dt, rival);
      rival.rival(haruna, dt, 0, player);
      contact(player, rival, haruna.width);
      if (player.distance >= haruna.length) return 'player';
      if (rival.distance >= haruna.length) return 'rival';
    }
    return 'timeout';
  }
  expect(race(true)).toBe('player');
  expect(race(false)).toBe('rival');
});
