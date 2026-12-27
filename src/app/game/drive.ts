import type { Track } from './track';
import type { RaceState } from './network';

export type Mode = 'story' | 'time' | 'duel' | 'online';
export interface Setup {
  car: number;
  paint?: string;
  engine: number;
  tires: number;
  gears: number;
}
export const fleet = [
  {
    make: 'TOYOTA',
    name: 'Sprinter Trueno',
    id: 'AE86',
    layout: 'FR',
    power: 130,
    kg: 940,
    accel: 8.1,
    grip: 1.02,
    top: 192,
    slide: 1.16,
  },
  {
    make: 'MAZDA',
    name: 'RX-7',
    id: 'FD3S',
    layout: 'FR',
    power: 265,
    kg: 1260,
    accel: 9.2,
    grip: 1.05,
    top: 241,
    slide: 1.02,
  },
  {
    make: 'NISSAN',
    name: 'Skyline GT-R',
    id: 'BNR32',
    layout: '4WD',
    power: 280,
    kg: 1430,
    accel: 10.2,
    grip: 0.98,
    top: 245,
    slide: 0.76,
  },
  {
    make: 'MAZDA',
    name: 'Savanna RX-7',
    id: 'FC3S',
    layout: 'FR',
    power: 205,
    kg: 1250,
    accel: 8.5,
    grip: 1.01,
    top: 220,
    slide: 1.1,
  },
  {
    make: 'MITSUBISHI',
    name: 'Lancer Evo III',
    id: 'CE9A',
    layout: '4WD',
    power: 270,
    kg: 1260,
    accel: 9.9,
    grip: 1.08,
    top: 228,
    slide: 0.8,
  },
  {
    make: 'NISSAN',
    name: 'Silvia',
    id: 'S13',
    layout: 'FR',
    power: 205,
    kg: 1150,
    accel: 8.7,
    grip: 0.97,
    top: 215,
    slide: 1.2,
  },
];
export const stock = (car = 0): Setup => ({ car, engine: 0, tires: 0, gears: 0 });
export function specs(setup: Setup) {
  const c = fleet[setup.car];
  return {
    ...c,
    accel: c.accel * (1 + 0.052 * setup.engine + 0.085 * setup.gears),
    top: c.top * (1 + 0.025 * setup.engine - 0.067 * setup.gears),
    grip: c.grip * (1 + 0.078 * setup.tires - 0.024 * setup.engine),
    slide: c.slide * (1 - 0.115 * setup.tires),
    power: Math.round(c.power * (1 + 0.09 * setup.engine)),
  };
}
export const chapters = [
  {
    name: '黃昏的約定',
    driver: '森川 凪',
    car: 5,
    text: '修車廠打烊前，凪把一支舊碼錶放在引擎蓋上。「先到山腳的人，明天帶隊。」從榛名的第一個彎開始，試著抓住他的煞車點。',
    end: '凪把碼錶交給了你。錶背刻著六座山的名字，下一個是赤城。',
  },
  {
    name: '楓葉的盲點',
    driver: '坂井 澪',
    car: 3,
    text: '赤城的落葉蓋住了路肩。澪的白色跑車總在入彎前讓出內線，引你提早轉向。守住節奏，在出彎時超車。',
    end: '澪收起路書，指向遠方的稜線。「去妙義吧。那裡有人在等這支錶。」',
  },
  {
    name: '夜行者',
    driver: '石井 迅',
    car: 2,
    text: '迅認出了那支碼錶，卻只肯在終點說出它的來歷。直線是他的主場，想拿回領先，就在夜色裡連好每個彎。',
    end: '碼錶來自一場未完的接力賽。當年的六位車手，如今分守六座山。',
  },
  {
    name: '一彎之差',
    driver: '北野 遙',
    car: 4,
    text: '遙只給你一次提醒。「看出口，別盯著我的尾燈。」在伊呂波坂連續折返的彎道上，記得留一點抓地力給下一彎。',
    end: '最後一彎，遙在後照鏡裡閃了兩下大燈。碼錶上第四道刻痕和她的簽名重疊。',
  },
  {
    name: '風的縫隙',
    driver: '宮下 玲',
    car: 1,
    text: '玲正在試跑一套新的齒比。她的黃車加速極快，卻在長彎後越跑越寬。等她滑向外側，再沿著彎心切進去。',
    end: '玲遞來一張泛黃的合照。站在最右邊的年輕人，是每天替你開門的修車廠老闆。',
  },
  {
    name: '殘光之後',
    driver: '青木 巧一',
    car: 0,
    text: '八方原終點前的最後一段路，當年因大雨封閉。老闆把碼錶歸零。「跑完這趟，替我們補上最後一筆時間。」',
    end: '六道刻痕終於有了完整的成績。隔天清晨，修車廠門前多了五輛熟悉的車。這一次，換你帶隊。',
  },
];
export function clock(seconds: number) {
  const ms = Math.floor(Math.max(0, seconds) * 1000);
  return (
    String(Math.floor(ms / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  );
}
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export function apex(track: Track, d: number) {
  const near = track.sample(d + 4).curve,
    far = track.sample(d + 42).curve;
  return Math.tanh(near * 64 - far * 35) * (track.width * 0.5 - 2);
}
export interface Input {
  throttle: boolean;
  brake: boolean;
  steer: number;
  handbrake: boolean;
}
export class Driver implements RaceState {
  distance = 0;
  speed = 0;
  yaw = 0;
  steer = 0;
  drift = false;
  brake = false;
  finish?: number;
  lateral = 0;
  slip = 0;
  hit = 0;
  points = 0;
  chain = 0;
  bestChain = 0;
  maxSpeed = 0;
  draft = 0;
  readonly car;
  constructor(
    readonly setup: Setup,
    public offset = 0,
  ) {
    this.car = specs(setup);
  }
  get kph() {
    return Math.round(this.speed * 3.6);
  }
  get gear() {
    return Math.min(6, 1 + Math.floor(this.kph / (this.car.top * 0.178)));
  }
  get rpm() {
    return clamp(
      1050 + (this.kph / this.car.top - (this.gear - 1) * 0.148) * 24300 + Math.abs(this.slip) * 3500,
      1000,
      8800,
    );
  }

  // 沿道路切線積分前進距離，橫向加速度取決於輪胎、轉向、側滑與彎道曲率。
  drive(track: Track, input: Input, dt: number, other?: Driver) {
    if (this.finish) return;
    const road = track.sample(this.distance);
    const delta = other ? other.distance - this.distance : 0;
    this.draft =
      other && delta > 4 && delta < 30 && Math.abs(other.offset - this.offset) < 2 ? (30 - delta) / 26 : 0;
    this.hit = Math.max(0, this.hit - dt);
    this.steer += (input.steer - this.steer) * (1 - Math.exp(-dt * (input.steer ? 9 : 13)));
    this.brake = input.brake || input.handbrake;
    const slide = input.handbrake && this.speed > 9 && Math.abs(this.steer) > 0.18;
    const grip = this.car.grip;
    const targetSlip = slide ? this.steer * 0.62 * this.car.slide : 0;
    this.slip += (targetSlip - this.slip) * (1 - Math.exp(-dt * (slide ? 5 : 3.7) * grip));
    this.drift = Math.abs(this.slip) > 0.13;
    const demand = road.curve * this.speed * this.speed;
    const traction = clamp(1 - Math.abs(demand) / (135 * grip), 0.56, 1);
    const thrust = input.throttle
      ? this.car.accel * (1 - (this.kph / this.car.top) ** 1.65) * (1 + this.draft * 0.25)
      : 0;
    const loss =
      (input.throttle ? 0.24 : 1.75) +
      this.speed * 0.013 +
      Math.abs(this.steer) * 1.1 +
      (input.brake ? 15 * grip : 0) +
      (input.handbrake ? 5.5 : 0) +
      Math.min(7, Math.abs(demand) * 0.068);
    this.speed = clamp(
      this.speed + dt * (thrust - loss - road.grade * 9.81),
      0,
      (this.car.top / 3.6) * 1.06,
    );
    const turn = this.steer * 18.7 * grip * traction + this.slip * 16;
    const pull = demand * (this.drift ? 0.34 : 0.52);
    this.lateral += (turn - pull - this.lateral * (this.drift ? 2.25 : 3.2) * grip) * dt;
    this.lateral = clamp(this.lateral, -this.speed * 0.44, this.speed * 0.44);
    const limit = track.width / 2 - 1.05;
    this.offset += this.lateral * dt;
    this.yaw = Math.atan2(this.lateral, Math.max(this.speed, 8)) * 0.67 + this.slip;
    if (Math.abs(this.offset) > limit) {
      this.offset = Math.sign(this.offset) * limit;
      if (!this.hit && Math.abs(this.lateral) > 0.6) {
        this.speed *= clamp(0.9 - Math.abs(this.lateral) * 0.046, 0.55, 0.88);
        this.hit = 0.38;
        this.slip *= 0.35;
      }
      this.lateral = -this.lateral * 0.25;
      this.speed = Math.max(0, this.speed - dt * (5 + Math.max(0, this.speed - 11) * 3.5));
      this.chain = 0;
    } else if (this.drift && !this.hit) {
      const score = dt * Math.abs(this.slip) * this.speed * 10 * (1 + Math.min(this.chain / 500, 2));
      this.chain += score;
      this.bestChain = Math.max(this.chain, this.bestChain);
      this.points += score;
    } else if (!this.drift) this.chain = 0;
    this.maxSpeed = Math.max(this.maxSpeed, this.kph);
    this.distance += (this.speed * dt * (1 - Math.abs(this.slip) * 0.15)) / (1 - road.curve * this.offset);
  }

  rival(track: Track, dt: number, level: number, player: Driver) {
    if (this.finish) return;
    const gap = player.distance - this.distance;
    let target = 34 + level * 2.75;
    for (let ahead = 0; ahead <= 80; ahead += 8) {
      const bend = Math.abs(track.sample(this.distance + ahead).curve);
      target = Math.min(target, Math.sqrt((11.8 + level * 1.9) / Math.max(0.001, bend) + ahead * 17));
    }
    target *= 1 + clamp(gap * 0.0007, -0.09, 0.09);
    this.brake = this.speed > target + 0.6;
    this.speed += clamp(target - this.speed, -13 * dt, (this.car.accel * 0.7 + level * 0.27) * dt);
    const line = gap > 0 && gap < 19 ? (player.offset > 0 ? -2.3 : 2.3) : apex(track, this.distance);
    const lateral = clamp((line - this.offset) * 1.6, -4, 4);
    this.offset += lateral * dt;
    const road = track.sample(this.distance);
    this.steer = clamp(road.curve * 40, -1, 1);
    this.drift = Math.abs(this.steer) > 0.8 && this.speed > 13;
    this.yaw = lateral / 32 + (this.drift ? this.steer * 0.28 : 0);
    this.distance += (dt * this.speed) / (1 - road.curve * this.offset);
  }
}

export function contact(a: Driver, b: Driver, width: number) {
  if (
    a.finish ||
    b.finish ||
    Math.abs(a.distance - b.distance) >= 4.15 ||
    Math.abs(a.offset - b.offset) >= 1.86
  )
    return;
  const front = a.distance >= b.distance ? a : b,
    back = front === a ? b : a;
  if (Math.abs(front.distance - back.distance) > 3.45) {
    back.distance = Math.max(0, front.distance - 4.15);
    back.speed = Math.min(front.speed * 0.98, back.speed);
    return;
  }
  const right = a.offset > b.offset ? a : b,
    left = a === right ? b : a;
  const center = clamp((right.offset + left.offset) * 0.5, 2 - width * 0.5, width * 0.5 - 2);
  right.offset = center + 0.94;
  left.offset = center - 0.94;
  right.lateral = Math.max(right.lateral, 0.3);
  left.lateral = Math.min(left.lateral, -0.3);
}
