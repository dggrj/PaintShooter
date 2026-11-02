import { fromGrid, fromRows, Grid } from './draw';

// ---- 16×16, 5–6 colours: quick time-killers ---------------------------------

export const mushroom = fromRows(
  'mushroom',
  'Mushroom',
  'nature',
  { '.': '#9fd8f0', k: '#2b2233', r: '#e0413a', w: '#fbf4e4', s: '#e8c99a', g: '#5bb04a' },
  [
    '................',
    '.....kkkkkk.....',
    '...kkrrrrwwkk...',
    '..krrwwrrwwwrrk.',
    '.krwwwwrrrwrrrk.',
    '.krwwwrrrrrrwwk.',
    'krrrwrrrwwrrwwrk',
    'krrrrrrwwwwrrrrk',
    'krwwrrrwwwwrrwrk',
    '.kkkkkkkkkkkkkk.',
    '.....kssssk.....',
    '....ksssswsk....',
    '....kssssssk....',
    '....kssssssk....',
    'gggggkkkkkkggggg',
    'gggggggggggggggg',
  ],
);

export const strawberry = fromRows(
  'strawberry',
  'Strawberry',
  'food',
  { '.': '#fdf0d5', k: '#3a1f2b', r: '#e63946', d: '#a4161a', y: '#ffd166', g: '#4caf50' },
  [
    '................',
    '......g..g......',
    '....gggggggg....',
    '...kggkggkggk...',
    '..krrrgrrgrrrk..',
    '.krryrrrryrrrdk.',
    '.krrrrrrrrrrydk.',
    '.kryrrryrrrrrdk.',
    '.krrrrrrrryrrdk.',
    '..kryrrrrrrrdk..',
    '..krrrryrrrddk..',
    '...krrrrrrddk...',
    '....kryrrddk....',
    '.....krrddk.....',
    '......kddk......',
    '.......kk.......',
  ],
);

export const frog = fromRows(
  'frog',
  'Frog',
  'animals',
  { '.': '#7ec8e3', k: '#1d3b2a', g: '#6cc04a', l: '#c5e86c', w: '#ffffff', m: '#f28fad' },
  [
    '................',
    '..kkkk....kkkk..',
    '.kwwwwk..kwwwwk.',
    'kwwwkkwkkwkkwwwk',
    'kwwwkkwkkwkkwwwk',
    'kgwwwwkggkwwwwgk',
    'kgggkkggggkkgggk',
    'kggggggggggggggk',
    'kgggggkggkgggggk',
    'kggggggggggggggk',
    'kgkkkkkkkkkkkkgk',
    'kggkmmmmmmmmkggk',
    '.kgglkkkkkklggk.',
    '..kgllllllllgk..',
    '...kkkkkkkkkk...',
    '................',
  ],
);

export const diamond = (() => {
  const pal = ['#1b1b3a', '#693668', '#a74482', '#f84aa7', '#ff3562', '#ffd23f'];
  const g = new Grid(16);
  g.each((x, y) => {
    const d = Math.abs(x - 8) + Math.abs(y - 8);
    if (d < 2) return 5;
    if (d < 4) return 4;
    if (d < 6.5) return 3;
    if (d < 9) return 2;
    if (d < 11.5) return 1;
    return 0;
  });
  // Little sparkles in the corners.
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]] as const) g.set(x, y, 5).set(x + 1, y, 3).set(x, y + 1, 3);
  return fromGrid('diamond', 'Diamond', 'abstract', pal, g);
})();
