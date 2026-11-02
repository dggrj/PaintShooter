import { fromGrid, Grid } from './draw';
import { Rng } from '../engine/rng';

// ---- 64×64, 7–10 colours: long sessions --------------------------------------

export const sunset = (() => {
  const [SKY1, SKY2, SKY3, SUN, FAR, NEAR, LAKE] = [0, 1, 2, 3, 4, 5, 6];
  const pal = ['#ffd28a', '#ff9e6d', '#e4607a', '#fff3c4', '#8a4f8f', '#3c2a5c', '#2b5d8a', '#fff3c4'];
  const g = new Grid(64, 64, SKY1);
  g.each((_x, y) => (y > 14 ? (y > 26 ? SKY3 : SKY2) : undefined));
  g.circle(32, 34, 11, SUN);
  const ridge = (base: number, amp: number, seed: number) => {
    const r = new Rng(seed);
    const pts: [number, number][] = [[0, 64]];
    for (let x = -4; x <= 68; x += 6 + r.int(5)) pts.push([x, base - r.next() * amp]);
    pts.push([64, 64]);
    return pts;
  };
  g.poly(ridge(38, 14, 3), FAR);
  g.poly(ridge(46, 12, 11), NEAR);
  g.rect(0, 46, 64, 18, LAKE);
  // sun reflection
  for (let i = 0; i < 6; i++) {
    const y = 48 + i * 2.6;
    const half = 9 - i * 1.2;
    g.rect(32 - half, y, half * 2, 1, SUN);
  }
  // birds
  for (const [x, y] of [[12, 9], [18, 6], [48, 11]] as const) g.set(x - 1, y - 1, NEAR).set(x, y, NEAR).set(x + 1, y - 1, NEAR).set(x - 2, y - 1, NEAR).set(x + 2, y - 1, NEAR);
  return fromGrid('sunset', 'Mountain Sunset', 'nature', pal, g);
})();

export const wave = (() => {
  const [SKY, DEEP, MID, LIGHT, FOAM, SUN, SAND] = [0, 1, 2, 3, 4, 5, 6];
  const pal = ['#f4e1c1', '#1d3557', '#457b9d', '#a8dadc', '#ffffff', '#e76f51', '#e9c46a'];
  const g = new Grid(64, 64, SKY);
  g.circle(50, 13, 6, SUN);
  // Main curling wave: outer disc minus inner hollow, plus a body sweeping right.
  g.each((x, y) => (y > 40 + Math.sin(x / 5) * 1.5 ? DEEP : undefined));
  g.circle(26, 34, 20, MID);
  g.poly([[26, 54], [64, 46], [64, 64], [0, 64], [0, 50]], MID);
  g.circle(30, 38, 11, SKY);
  g.each((x, y) => (y > 49 && ((x - 30) ** 2 + (y - 38) ** 2 <= 121) ? MID : undefined));
  g.ring(26, 34, 17, 20, LIGHT);
  g.each((x, y, c) => (c === LIGHT && y > 40 && x > 30 ? MID : undefined));
  // foam claws along the crest
  for (let a = Math.PI * 1.05; a < Math.PI * 2.15; a += 0.22) {
    const x = 26 + Math.cos(a) * 20;
    const y = 34 + Math.sin(a) * 20;
    g.circle(x, y, 2.4, FOAM);
  }
  g.circle(41, 30, 2.6, FOAM).circle(40, 34, 2, FOAM);
  // deep stripes in the body
  g.each((x, y, c) => (c === MID && y > 48 && Math.abs(((y + x * 0.25) % 6) - 3) < 0.7 ? DEEP : undefined));
  g.each((x, y) => (y > 60 + Math.sin(x / 4) ? SAND : undefined));
  return fromGrid('wave', 'Ocean Wave', 'nature', pal, g);
})();

export const rocket = (() => {
  const [SPACE, STAR, BODY, RED, WIN, RIM, FLAME, FLAME2, PLANET] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const pal = ['#14123a', '#ffffff', '#c5cfdc', '#e63946', '#4cc9f0', '#6c757d', '#f77f00', '#ffd166', '#8e7dbe'];
  const g = new Grid(64, 64, SPACE);
  const rng = new Rng(5);
  for (let i = 0; i < 40; i++) g.set(rng.int(64), rng.int(64), rng.next() < 0.3 ? FLAME2 : STAR);
  g.circle(54, 54, 13, PLANET);
  g.ring(54, 54, 15, 16.5, RIM);
  // flames
  g.poly([[25, 47], [32, 63], [39, 47]], FLAME);
  g.poly([[28, 47], [32, 58], [36, 47]], FLAME2);
  // fins
  g.poly([[22, 34], [14, 48], [22, 46]], RED);
  g.poly([[42, 34], [50, 48], [42, 46]], RED);
  // body: pointed capsule
  g.each((x, y) => {
    if (y < 8 || y > 47) return undefined;
    const half = y < 22 ? 10 * Math.sqrt((y - 8) / 14) : 10;
    return Math.abs(x - 32) <= half ? BODY : undefined;
  });
  g.each((_x, y, c) => (c === BODY && y < 15 ? RED : undefined));
  g.rect(22, 42, 20, 3, RED);
  g.rect(29, 47, 6, 2, RIM);
  g.circle(32, 28, 5.5, RIM);
  g.circle(32, 28, 4, WIN);
  g.set(30, 26, STAR).set(31, 26, STAR).set(30, 27, STAR);
  g.line(26.5, 18, 26.5, 40, RIM, 1);
  return fromGrid('rocket', 'Rocket', 'food', pal, g);
})();

export const mandala = (() => {
  const pal = ['#14213d', '#fca311', '#e85d75', '#5fa8d3', '#ffffff', '#7b2cbf', '#2ec4b6', '#ffd6a5'];
  const g = new Grid(64, 64, 0);
  g.each((x, y) => {
    const dx = x - 32;
    const dy = y - 32;
    const r = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    const petals8 = Math.cos(a * 8);
    const petals12 = Math.cos(a * 12);
    if (r < 3.5) return 1;
    if (r < 7 + 1.5 * petals8) return 2;
    if (r < 10) return 7;
    if (r < 15 + 3 * petals8) return 3;
    if (r < 17.5) return 4;
    if (r < 22 + 2.5 * petals12) return 5;
    if (r < 24 + 2.5 * petals12) return 1;
    if (r < 28 + 1.5 * Math.cos(a * 16)) return 6;
    if (r < 29.5) return 4;
    // corner flourishes
    if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 2.2 && r < 42) return 2;
    return 0;
  });
  return fromGrid('mandala', 'Mandala', 'abstract', pal, g);
})();
