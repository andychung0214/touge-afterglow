import type { Track } from './track';

export type SceneMode = 'auto' | 'detail' | 'classic';
export interface Detail {
  sky: HTMLImageElement;
  forest: HTMLImageElement;
  asphalt: HTMLImageElement;
  concrete: HTMLImageElement;
}

export function useDetail(mode: SceneMode): boolean {
  if (mode !== 'auto') return mode === 'detail';
  const device = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return !device.connection?.saveData && (device.deviceMemory ?? 4) > 2;
}

/** 僅在選定賽道後下載它的時段與共用材質，超時或離線時仍可使用原有場景。 */
export async function prepare(track: Track): Promise<Detail | undefined> {
  const sun = ['dusk', 'day', 'night', 'dusk', 'night', 'day'][track.id];
  const images = ['sky-' + sun, 'forest', 'asphalt', 'concrete'].map((name) => {
    const image = new Image();
    image.decoding = 'async';
    image.src = 'detail/' + name + '.webp';
    return image;
  });
  let timer: number | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = window.setTimeout(() => resolve(false), 4500);
  });
  try {
    const loaded = await Promise.race([Promise.all(images.map((i) => i.decode())), timeout]);
    if (!loaded) return undefined;
    const [sky, forest, asphalt, concrete] = images;
    return { sky, forest, asphalt, concrete };
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timer);
  }
}
