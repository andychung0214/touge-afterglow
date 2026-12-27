import { profiles } from './track-profiles';

export interface TrackSample {
  x: number;
  y: number;
  z: number;
  /** 由 -Z 順時針旋轉的連續弧度，跨過 ±π 時不折返。 */
  yaw: number;
  /** 每水平前進 1 公尺的高差，下坡為負。 */
  grade: number;
  /** 每公尺的方向角變化，右彎為正。 */
  curve: number;
}

export interface Track {
  id: number;
  name: string;
  english: string;
  length: number;
  width: number;
  drop: number;
  sample(distance: number): TrackSample;
}

const passes = [
  { name: '榛名山', english: 'HARUNA', width: 11.8 },
  { name: '赤城山', english: 'AKAGI', width: 11.2 },
  { name: '妙義山', english: 'MYOGI', width: 11.4 },
  { name: '伊呂波坂', english: 'IROHAZAKA', width: 10.6 },
  { name: '碓氷峠', english: 'USUI', width: 11 },
  { name: '八方原', english: 'HAPPOGAHARA', width: 10.4 },
];

/** 用 Catmull–Rom 補出每公尺的方向角或標高，讓彎道與坡度平順銜接。 */
function interpolate(values: number[], spacing: number, scale: number): Float64Array {
  const last = values.length - 1;
  const result = new Float64Array(last * spacing + 1);
  for (let i = 0; i < last; i++) {
    const a = values[Math.max(0, i - 1)]!;
    const b = values[i]!;
    const c = values[i + 1]!;
    const d = values[Math.min(last, i + 2)]!;
    for (let j = 0; j < spacing; j++) {
      const t = j / spacing;
      const delta = t * 0.5 * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      result[i * spacing + j] = (b - values[0]! + delta) / scale;
    }
  }
  result[last * spacing] = (values[last]! - values[0]!) / scale;
  return result;
}

function buildTrack(pass: (typeof passes)[number], id: number): Track {
  const profile = profiles[id]!;
  const yaw = interpolate(profile.heading, 8, 1000);
  const y = interpolate(profile.altitude, 32, 10);
  const length = yaw.length - 1;
  const x = new Float64Array(yaw.length);
  const z = new Float64Array(yaw.length);
  const curve = new Float64Array(yaw.length);
  const grade = new Float64Array(yaw.length);

  // 只在載入時沿中線積分一次。行駛、繪圖及對手選線均取用同一組座標。
  for (let i = 1; i <= length; i++) {
    const mid = (yaw[i - 1]! + yaw[i]!) / 2;
    x[i] = x[i - 1]! + Math.sin(mid);
    z[i] = z[i - 1]! - Math.cos(mid);
    if (i < length) {
      curve[i] = (yaw[i + 1]! - yaw[i - 1]!) / 2;
      grade[i] = (y[i + 1]! - y[i - 1]!) / 2;
    }
  }
  grade[0] = y[1]! - y[0]!;
  grade[length] = y[length]! - y[length - 1]!;

  return {
    ...pass,
    id,
    length,
    drop: -y[length]!,
    sample(distance) {
      // 起跑線後方及終點後方沿切線延伸，供攝影機和緩衝區使用。
      if (distance < 0 || distance >= length) {
        const edge = distance < 0 ? 0 : length;
        const extra = distance - edge;
        return {
          x: x[edge]! + Math.sin(yaw[edge]!) * extra,
          y: y[edge]! + grade[edge]! * extra,
          z: z[edge]! - Math.cos(yaw[edge]!) * extra,
          yaw: yaw[edge]!,
          grade: grade[edge]!,
          curve: 0,
        };
      }

      const i = Math.floor(distance);
      const j = i + 1;
      const t = distance - i;
      return {
        x: x[i]! + (x[j]! - x[i]!) * t,
        y: y[i]! + (y[j]! - y[i]!) * t,
        z: z[i]! + (z[j]! - z[i]!) * t,
        yaw: yaw[i]! + (yaw[j]! - yaw[i]!) * t,
        grade: grade[i]! + (grade[j]! - grade[i]!) * t,
        curve: curve[i]! + (curve[j]! - curve[i]!) * t,
      };
    },
  };
}

export const tracks: Track[] = passes.map(buildTrack);
