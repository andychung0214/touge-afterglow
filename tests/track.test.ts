import { tracks } from '../src/app/game/track';

test('六條賽道有固定的識別碼、名稱、里程與落差', () => {
  expect(tracks.map((t) => [t.id, t.name, t.length, t.drop])).toEqual([
    [0, '榛名山', 6528, 373.5],
    [1, '赤城山', 6272, 440.9],
    [2, '妙義山', 5248, 259],
    [3, '伊呂波坂', 5728, 416.3],
    [4, '碓氷峠', 6400, 265.1],
    [5, '八方原', 5856, 384.8],
  ]);
});

describe.each(tracks)('$name', (track) => {
  test('起點與終點外的切線可供攝影機取樣', () => {
    expect(track.sample(0)).toMatchObject({ x: 0, y: 0, z: 0, yaw: 0 });
    expect(track.sample(track.length).y).toBe(-track.drop);
    for (const [edge, extra] of [
      [0, -80],
      [track.length, 80],
    ]) {
      const a = track.sample(edge);
      const b = track.sample(edge + extra);
      expect(b.curve).toBe(0);
      expect(b.yaw).toBe(a.yaw);
      expect(b.x - a.x).toBeCloseTo(Math.sin(a.yaw) * extra, 8);
      expect(b.z - a.z).toBeCloseTo(-Math.cos(a.yaw) * extra, 8);
      expect(b.y - a.y).toBeCloseTo(a.grade * extra, 8);
    }
  });

  test('逐公尺的座標、方向角和坡度一致，轉向與高差不突跳', () => {
    let maxError = 0;
    let maxCurve = 0;
    let maxGrade = 0;
    let maxHeadingChange = 0;
    let maxGradeChange = 0;
    let minCurve = 0;
    for (let d = 0; d < track.length; d++) {
      const a = track.sample(d);
      const b = track.sample(d + 1);
      const mid = track.sample(d + 0.5);
      maxError = Math.max(
        maxError,
        Math.abs(b.x - a.x - Math.sin(mid.yaw)),
        Math.abs(b.z - a.z + Math.cos(mid.yaw)),
        Math.abs(b.y - a.y - mid.grade),
      );
      maxHeadingChange = Math.max(maxHeadingChange, Math.abs(b.yaw - a.yaw));
      maxGradeChange = Math.max(maxGradeChange, Math.abs(b.grade - a.grade));
      maxGrade = Math.max(maxGrade, Math.abs(a.grade));
      maxCurve = Math.max(maxCurve, a.curve);
      minCurve = Math.min(minCurve, a.curve);
    }
    expect(maxError).toBeLessThan(0.001);
    expect(maxHeadingChange).toBeLessThan(1 / 18);
    expect(maxGradeChange).toBeLessThan(0.005);
    expect(maxGrade).toBeLessThan(0.16);
    expect(maxCurve).toBeGreaterThan(1 / 40);
    expect(minCurve).toBeLessThan(-1 / 40);
    expect(Math.max(maxCurve, -minCurve)).toBeLessThan(1 / 18);
  });

  test('相隔至少 80 公尺的路段留有雙側護欄空間', () => {
    const points = Array.from({ length: track.length / 8 + 1 }, (_, i) => track.sample(i * 8));
    let closest = Infinity;
    for (let i = 10; i < points.length; i++) {
      for (let j = 0; j <= i - 10; j++) {
        const dx = points[i].x - points[j].x;
        const dz = points[i].z - points[j].z;
        const squared = dx * dx + dz * dz;
        if (squared < closest) closest = squared;
      }
    }
    expect(Math.sqrt(closest)).toBeGreaterThan(track.width * 2);
  });
});
