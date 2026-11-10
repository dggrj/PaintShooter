/** Side of the image a shot is fired FROM. */
export type Side = 'top' | 'right' | 'bottom' | 'left';
export type Corner = 'tl' | 'tr' | 'br' | 'bl';

export const CORNERS: Corner[] = ['tl', 'tr', 'br', 'bl'];

/** A row (fired from left/right) or column (fired from top/bottom). */
export interface Lane {
  side: Side;
  /** Column index for top/bottom, row index for left/right. */
  index: number;
}

/** A flattened, palette-indexed image. */
export interface Picture {
  id: string;
  name: string;
  theme?: string;
  w: number;
  h: number;
  /** CSS hex colors, e.g. '#ff8800'. */
  palette: string[];
  /** Row-major palette indices, length w*h. */
  pixels: Uint8Array;
  custom?: boolean;
}

export type ColorMode = 'pick' | 'cycle' | 'random';
export type TriggerMode = 'manual' | 'limited';
export type TravelMode = 'pure' | 'coast';
export type BurstPreset = 'edge' | 'half' | 'lap' | 'custom';
/**
 * What happens when a shot would seal an empty pixel off from all four sides.
 * - continue: the pixel becomes a hole; play on, scored by % painted.
 * - fizzle:   the shot splats harmlessly instead (counts as wasted).
 * - gameover: the original rule; the round is lost immediately.
 */
export type SealRule = 'continue' | 'fizzle' | 'gameover';

export interface GameSettings {
  colorMode: ColorMode;
  trigger: TriggerMode;
  travel: TravelMode;
  burst: BurstPreset;
  burstCustom: number;
  /** Lanes per second; 0 = auto (scales with image size). */
  fireRate: number;
  sealRule: SealRule;
  /** % painted needed for 1, 2 and 3 stars. */
  stars: [number, number, number];
}

export const DEFAULT_SETTINGS: GameSettings = {
  colorMode: 'pick',
  trigger: 'manual',
  travel: 'coast',
  burst: 'edge',
  burstCustom: 24,
  fireRate: 0,
  sealRule: 'continue',
  stars: [70, 90, 100],
};

/** Stars earned for a completion percentage. */
export function starsFor(pct: number, thresholds: [number, number, number]): number {
  return thresholds.filter((t) => pct >= t).length;
}

/** One recorded shot: perimeter position fired at and the color used. */
export interface ShotRecord {
  pos: number;
  color: number;
}
