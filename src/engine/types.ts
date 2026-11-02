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

export interface GameSettings {
  colorMode: ColorMode;
  trigger: TriggerMode;
  travel: TravelMode;
  burst: BurstPreset;
  burstCustom: number;
  /** Lanes per second; 0 = auto (scales with image size). */
  fireRate: number;
}

export const DEFAULT_SETTINGS: GameSettings = {
  colorMode: 'pick',
  trigger: 'manual',
  travel: 'coast',
  burst: 'edge',
  burstCustom: 24,
  fireRate: 0,
};

/** One recorded shot: perimeter position fired at and the color used. */
export interface ShotRecord {
  pos: number;
  color: number;
}
