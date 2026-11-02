import type { Picture } from '../engine/types';
import { diamond, frog, mushroom, strawberry } from './small';
import { cat, fish, fox, penguin, potion, stainedGlass, sushi, tree } from './medium';
import { mandala, rocket, sunset, wave } from './large';

export const THEMES: Record<string, string> = {
  nature: 'Nature',
  animals: 'Animals',
  food: 'Food & Objects',
  abstract: 'Abstract',
};

export const LEVELS: Picture[] = [
  // 16×16
  mushroom,
  strawberry,
  frog,
  diamond,
  // 32×32
  cat,
  fox,
  penguin,
  fish,
  sushi,
  potion,
  tree,
  stainedGlass,
  // 64×64
  sunset,
  wave,
  rocket,
  mandala,
];

export function levelById(id: string): Picture | undefined {
  return LEVELS.find((l) => l.id === id);
}
