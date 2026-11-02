import { fromGrid, Grid } from './draw';
import { Rng } from '../engine/rng';

// ---- 32×32, 6–8 colours ------------------------------------------------------

export const cat = (() => {
  const [BG, K, FUR, LIGHT, EYE, NOSE, STRIPE, EAR] = [0, 1, 2, 3, 4, 5, 6, 7];
  const pal = ['#cfe6f5', '#2d2a32', '#f29e4c', '#fde4c3', '#5bc06c', '#e56b8a', '#c9692a', '#f6a6b2'];
  const g = new Grid(32, 32, BG);
  g.poly([[4.5, 15], [7, 3.5], [14, 9]], FUR);
  g.poly([[27.5, 15], [25, 3.5], [18, 9]], FUR);
  g.poly([[7, 12], [8, 6.5], [12, 9.5]], EAR);
  g.poly([[25, 12], [24, 6.5], [20, 9.5]], EAR);
  g.ellipse(16, 18, 12.5, 10.5, FUR);
  // forehead stripes
  g.line(16, 8.5, 16, 12, STRIPE, 1.2).line(13, 9, 13.5, 11.5, STRIPE, 1.1).line(19, 9, 18.5, 11.5, STRIPE, 1.1);
  g.line(4.5, 17, 7.5, 17.5, STRIPE, 1.1).line(27.5, 17, 24.5, 17.5, STRIPE, 1.1);
  // muzzle + chin
  g.ellipse(13, 22.5, 4.2, 3.2, LIGHT).ellipse(19, 22.5, 4.2, 3.2, LIGHT).ellipse(16, 25, 3.5, 2.5, LIGHT);
  // eyes
  g.ellipse(10.5, 16, 2.6, 3, EYE).ellipse(21.5, 16, 2.6, 3, EYE);
  g.rect(10, 14, 1, 4, K).rect(21, 14, 1, 4, K);
  g.set(11, 14, LIGHT).set(22, 14, LIGHT);
  // nose + mouth
  g.poly([[14, 19.5], [18, 19.5], [16, 22]], NOSE);
  g.set(15, 22, K).set(16, 22, K).set(14, 23, K).set(17, 23, K).set(13, 23, K).set(18, 23, K);
  // whiskers
  g.line(1, 20, 8, 21.5, K, 0.8).line(1, 24, 8, 23, K, 0.8);
  g.line(31, 20, 24, 21.5, K, 0.8).line(31, 24, 24, 23, K, 0.8);
  g.outline([FUR, LIGHT, EAR, STRIPE], K, [BG]);
  return fromGrid('cat', 'Cat', 'animals', pal, g);
})();

export const fox = (() => {
  const [BG, K, OR, WH, DK, LEAF] = [0, 1, 2, 3, 4, 5];
  const pal = ['#bfe3c0', '#2b1d1a', '#e8702a', '#fff6e9', '#7a3b1e', '#6aa86c'];
  const g = new Grid(32, 32, BG);
  // background leaves
  for (const [x, y] of [[3, 26], [28, 27], [4, 4], [27, 5]] as const) g.ellipse(x, y, 3, 1.6, LEAF);
  g.poly([[4, 10], [8.5, 1.5], [13.5, 9], [18.5, 9], [23.5, 1.5], [28, 10], [27.5, 18], [16, 29.5], [4.5, 18]], OR);
  g.poly([[7, 9], [8.7, 4], [11.5, 8.8]], DK);
  g.poly([[25, 9], [23.3, 4], [20.5, 8.8]], DK);
  g.poly([[4.5, 17], [11, 18.5], [16, 24], [16, 29.5]], WH);
  g.poly([[27.5, 17], [21, 18.5], [16, 24], [16, 29.5]], WH);
  g.ellipse(11, 15, 1.6, 2, K).ellipse(21, 15, 1.6, 2, K);
  g.set(11, 14, WH).set(21, 14, WH);
  g.ellipse(16, 27.5, 2.2, 1.6, K);
  g.outline([OR, WH, DK], K, [BG, LEAF]);
  return fromGrid('fox', 'Fox', 'animals', pal, g);
})();

export const penguin = (() => {
  const [BG, K, WH, OR, PINK, ICE] = [0, 1, 2, 3, 4, 5];
  const pal = ['#cfe8f7', '#24303d', '#ffffff', '#f4a03a', '#f7a1b0', '#8ec5e8'];
  const g = new Grid(32, 32, BG);
  g.rect(0, 27, 32, 5, ICE);
  g.ellipse(5.5, 19, 2.5, 6, K).ellipse(26.5, 19, 2.5, 6, K);
  g.ellipse(16, 17, 10, 12, K);
  g.ellipse(16, 20.5, 7, 8.5, WH);
  g.ellipse(12.5, 12.5, 3.6, 3.6, WH).ellipse(19.5, 12.5, 3.6, 3.6, WH);
  g.rect(12, 12, 2, 2, K).rect(18, 12, 2, 2, K);
  g.set(12, 12, WH).set(18, 12, WH);
  g.poly([[13.5, 15.5], [18.5, 15.5], [16, 18.5]], OR);
  g.ellipse(10.5, 16.5, 1.3, 0.9, PINK).ellipse(21.5, 16.5, 1.3, 0.9, PINK);
  g.ellipse(12, 29, 3.2, 1.6, OR).ellipse(20, 29, 3.2, 1.6, OR);
  // snowflakes
  for (const [x, y] of [[3, 3], [27, 2], [29, 9], [2, 10]] as const) g.set(x, y, WH).set(x - 1, y, WH).set(x + 1, y, WH).set(x, y - 1, WH).set(x, y + 1, WH);
  return fromGrid('penguin', 'Penguin', 'animals', pal, g);
})();

export const fish = (() => {
  const [BG, K, OR, WH, BUB, WEED, SAND] = [0, 1, 2, 3, 4, 5, 6];
  const pal = ['#4cc9f0', '#1d1d1d', '#f77f00', '#ffffff', '#bde8f6', '#2a9d5c', '#f2d49b'];
  const g = new Grid(32, 32, BG);
  g.each((x, y) => (y > 27 + Math.sin(x / 3) ? SAND : undefined));
  g.each((x, y) => (Math.abs(x - 4 - Math.sin(y / 2.2) * 1.2) < 1.1 && y > 13 ? WEED : undefined));
  g.each((x, y) => (Math.abs(x - 27 - Math.sin(y / 2) * 1.2) < 1.1 && y > 18 ? WEED : undefined));
  g.poly([[23, 15.5], [30, 9], [30, 23]], OR);
  g.ellipse(15, 16, 10.5, 7.5, OR);
  g.poly([[12, 9], [17, 5.5], [20, 9.5]], OR);
  // white bands
  g.each((x, y) => (Math.abs(x - 10 - (y - 16) * 0.15) < 1.6 && ((x - 15) / 10.5) ** 2 + ((y - 16) / 7.5) ** 2 <= 1 ? WH : undefined));
  g.each((x, y) => (Math.abs(x - 18.5 + (y - 16) * 0.15) < 1.4 && ((x - 15) / 10.5) ** 2 + ((y - 16) / 7.5) ** 2 <= 1 ? WH : undefined));
  g.each((x, y) => (Math.abs(x - 25.5) < 1 && y > 10 && y < 22 && ((x - 26.5) / 4) ** 2 + ((y - 16) / 6) ** 2 <= 1 ? WH : undefined));
  g.circle(7.5, 14.5, 1.5, K);
  g.set(7, 13, WH);
  g.outline([OR, WH], K, [BG, BUB]);
  for (const [x, y, r] of [[6, 5, 1.6], [9, 2, 1], [24, 4, 1.3]] as const) g.circle(x, y, r, BUB);
  return fromGrid('fish', 'Clownfish', 'animals', pal, g);
})();

export const sushi = (() => {
  const [BG, K, RICE, SHADE, SALMON, STRIPE, NORI, PLATE] = [0, 1, 2, 3, 4, 5, 6, 7];
  const pal = ['#8fb8de', '#2b2d42', '#fbfbf2', '#cbbfa8', '#f4845f', '#fcc8a8', '#2f6b45', '#34495e'];
  const g = new Grid(32, 32, BG);
  g.ellipse(16, 22, 15, 7.5, PLATE);
  g.ellipse(16, 21, 12.5, 5.2, K);
  g.ellipse(16, 20, 11.5, 4.5, RICE);
  g.each((_x, y, c) => (c === RICE && y > 21 ? SHADE : undefined));
  g.poly([[3.5, 15.5], [8, 9.5], [20, 8.5], [29, 12.5], [28, 17.5], [17, 20], [5, 19]], SALMON);
  g.each((x, y, c) => (c === SALMON && Math.abs(((x * 0.7 + y) % 5) - 2.5) < 0.7 ? STRIPE : undefined));
  g.rect(13, 8, 5, 13, NORI);
  g.each((x, y, c) => (c === NORI && (y < 8.6 + (x - 13) * 0.0 || y > 19.5 + (x - 13) * -0.15) ? BG : undefined));
  g.outline([SALMON, STRIPE, NORI], K, [BG]);
  return fromGrid('sushi', 'Sushi', 'food', pal, g);
})();

export const potion = (() => {
  const [BG, K, GLASS, LIQ, CORK, HI, SPARK, LIQ2] = [0, 1, 2, 3, 4, 5, 6, 7];
  const pal = ['#2b2140', '#120d1f', '#a9def9', '#e056a0', '#b07a4f', '#ffffff', '#ffd166', '#a2317a'];
  const g = new Grid(32, 32, BG);
  g.circle(16, 20.5, 9.5, GLASS);
  g.rect(12.5, 6, 7, 8, GLASS);
  g.rect(11.5, 5, 9, 2, GLASS);
  g.each((x, y, c) => (c === GLASS && y > 17 + Math.sin(x / 1.8) * 0.8 ? LIQ : undefined));
  g.each((x, y, c) => (c === LIQ && ((x - 16) / 9.5) ** 2 + ((y - 20.5) / 9.5) ** 2 > 0.55 && x > 16 && y > 20 ? LIQ2 : undefined));
  g.rect(13.5, 2, 5, 4, CORK);
  g.line(10.5, 16, 9.5, 21, HI, 1.2).set(11, 14, HI);
  for (const [x, y] of [[14, 23], [18, 20], [16, 26], [19, 24]] as const) g.set(x, y, HI);
  g.outline([GLASS, LIQ, LIQ2, CORK, HI], K, [BG]);
  for (const [x, y] of [[4, 6], [27, 9], [6, 27], [26, 26], [24, 3]] as const)
    g.set(x, y, SPARK).set(x - 1, y, SPARK).set(x + 1, y, SPARK).set(x, y - 1, SPARK).set(x, y + 1, SPARK);
  return fromGrid('potion', 'Potion', 'food', pal, g);
})();

export const tree = (() => {
  const [SKY, LEAF, DARK, TRUNK, GRASS, APPLE, CLOUD] = [0, 1, 2, 3, 4, 5, 6];
  const pal = ['#a8dadc', '#52b788', '#2d6a4f', '#7f5539', '#c3dd8f', '#e63946', '#f1faee'];
  const g = new Grid(32, 32, SKY);
  g.ellipse(6, 5, 4, 1.8, CLOUD).ellipse(9, 4, 3, 2, CLOUD).ellipse(25, 8, 4, 1.6, CLOUD);
  g.ellipse(16, 30, 20, 5, GRASS);
  g.poly([[13.5, 29], [14.5, 17], [17.5, 17], [18.5, 29]], TRUNK);
  g.poly([[14.5, 21], [10, 17.5], [11, 17], [15, 19.5]], TRUNK);
  for (const [x, y, r] of [[16, 11, 8], [9.5, 14, 5.5], [22.5, 14, 5.5], [12, 7.5, 5], [20, 7.5, 5]] as const) g.circle(x, y, r, LEAF);
  g.each((x, y, c) => (c === LEAF && x + y * 1.2 > 37 ? DARK : undefined));
  for (const [x, y] of [[11, 10], [19, 6], [22, 13], [14, 15], [8, 15], [17, 11]] as const) g.circle(x, y, 1.1, APPLE);
  return fromGrid('tree', 'Apple Tree', 'nature', pal, g);
})();

export const stainedGlass = (() => {
  const pal = ['#1c1c28', '#e63946', '#457b9d', '#ffd166', '#2a9d8f', '#9b5de5', '#f4a261'];
  const g = new Grid(32, 32, 0);
  const rng = new Rng(7);
  const pts = Array.from({ length: 22 }, () => [rng.next() * 32, rng.next() * 32, 1 + rng.int(6)]);
  g.each((x, y) => {
    let a = Infinity,
      b = Infinity,
      c = 1;
    for (const [px, py, pc] of pts) {
      const d = Math.hypot(x - px, y - py);
      if (d < a) {
        b = a;
        a = d;
        c = pc;
      } else if (d < b) b = d;
    }
    return b - a < 0.9 ? 0 : c;
  });
  g.rect(0, 0, 32, 1, 0).rect(0, 31, 32, 1, 0).rect(0, 0, 1, 32, 0).rect(31, 0, 1, 32, 0);
  return fromGrid('glass', 'Stained Glass', 'abstract', pal, g);
})();
