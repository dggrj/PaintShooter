# PaintShooter

A mobile-first browser puzzle game. You don't place pixels yourself. A little paint-gun robot circles the picture and fires your colour inward, and the image builds itself **from the inside out**. Careless shots can wall a pixel off from all four sides, and then the picture can never be finished.

Finished pictures can be replayed at speed as a **team of paintball robots** and saved as a video.

## Rules

- **Lanes.** Every row and column is a lane. The gun travels **clockwise** around the track, starting from the corner you pick. That corner stays selected until you change it. As it passes each lane, it fires one shot inward:
  - top edge: fires down columns
  - right edge: fires left into rows
  - bottom edge: fires up columns
  - left edge: fires right into rows
- **Innermost match.** A shot flies over empty pixels until it hits paint. Among the pixels it can reach whose target colour matches the gun's colour, it lands on the one **nearest the centre**. If none match, the shot is wasted. Every pixel painted is therefore correct.
- **Sealed pixels.** If an empty pixel ends up with paint on all four sides (left, right, above and below it, anywhere along its row and column), no shot can ever reach it. By default it becomes a **hole** and play continues. The round ends when only holes are left, or when you tap 🏁 Finish. You're scored on the **% of the picture painted**: ★ at 70%, ★★ at 90%, ★★★ at 100%.

### Modes (playtest switches in the debug menu)

| Setting | Options |
|---|---|
| Trigger | **Manual**: fires while FIRE is held. **Limited**: each launch fires a fixed burst (one edge, half a lap, a full lap, or a custom size) and can't be stopped. |
| Colour | **Pick**: tap a swatch. **Cycle**: the colour steps through the palette after each launch (Manual only). **Random**: a Tetris-style queue that shows the next two colours. |
| Sealing | **Keep going** (default): sealed pixels become holes and you're scored by % painted. **Shot fizzles**: a shot that would seal splats harmlessly instead. **Game over**: the original strict rule. |
| Stars | Thresholds for ★/★★/★★★ (default 70 / 90 / 100%). |
| Travel | **Coast** (default): once launched, the gun keeps circling and fires only while held, so timing matters. **Pure**: the gun moves only while firing, always starts from the corner, and fires every lane it passes. |

**Playtest finding:** in **Coast**, every image is provably solvable. Paint ring by ring, innermost first, each pixel from its nearest edge. A pixel's path to its nearest edge crosses only shallower pixels, and a shot down that lane can only land in the same ring. In **Pure**, the forced shots in the first lanes are brutal. A greedy solver and a beam-search solver both failed to finish any starter image in Pure mode (`npm run validate` prints how far they got). It's kept as a toggle so you can judge it by feel.

**Scoring calibration** (simulated players on 8 starters, Keep going rule):

| Player | Typical score |
|---|---|
| Random holds | 41–62% |
| Knows the inside-out strategy, timing off by a lane | 75–93% |
| Strategy plus perfect timing | 100% |

Shot fizzles scored lower for the same players (36–87%), because blocked pixels accumulate and the board stalls.

### Debug menu

Open it with `?debug` in the URL, or tap the **PaintShooter** title 5 times. It has the mode switches, fire rate, ghost opacity, a landing-preview overlay (white dots show where each lane would land; red means the shot would seal something; yellow outlines mark pixels with only one open side left), undo, and **Auto-solve** for testing replays.

## Colour counts

- 16×16: 5–6 colours
- 32×32: 6–8 colours
- 64×64: 7–10 colours
- Uploads: auto picks 6–10, with a manual slider from 5 to 12.

Each extra colour is another palette switch and another chance to leave a gap. More than about 10 also makes Cycle and Random modes feel like noise. Colours closer than ΔOKLab 0.06 are merged so swatches stay distinguishable on a phone.

## Uploading images

Pick any photo. The image is centre-cropped (or kept whole), downscaled with area averaging to 16–128 px, and posterized with k-means in OKLab colour space. Stray single pixels are cleaned up. Images that are already flat (≤12 exact colours, e.g. pixel art) keep their exact palette. Everything stays on the device in `localStorage`.

## Starter images

There are 16 starters across 4 themes and 3 sizes: Mushroom, Strawberry, Frog and Diamond (16×16); Cat, Fox, Penguin, Clownfish, Sushi, Potion, Apple Tree and Stained Glass (32×32); and Mountain Sunset, Ocean Wave, Rocket and Mandala (64×64). The 16×16 images are hand-drawn character grids. The larger ones are drawn with a small shape DSL (`src/levels/draw.ts`).

```bash
npm run sheet -- contact-sheet.png   # render all starters to a PNG
npm run validate                     # palette/size checks + solver report
```

## Development

```bash
npm install
npm run dev        # http://localhost:5173  (add ?debug)
npm test           # vitest: rules, modes, saves, solvers, posterize, levels
npm run build      # typecheck + production build to dist/
```

The stack is Vite, TypeScript and Canvas 2D, with no UI framework (about 26 KB gzipped). It's an installable PWA with an offline service worker. `.github/workflows/deploy.yml` publishes `main` to GitHub Pages; enable it under **Settings → Pages → Source: GitHub Actions**.

### Layout

```
src/engine/    rules (board.ts), track (gun.ts), modes + timing (game.ts), solvers
src/render/    BoardView: board, ghost, track, robots, projectiles, splats
src/replay/    robot-team choreography for replays
src/image/     OKLab colour + posterize + upload downscaling
src/levels/    starter art
src/ui/        home, game, upload, replay, debug panel
scripts/       contact sheet, validator, icon generator
```

### Controls

Hold **FIRE**, or Space on a keyboard. Tap a swatch or press 1–9 to pick a colour. Tap a corner of the board or use the corner buttons to choose a start corner (Q/E/Z/C on a keyboard).
