// Turn the artifact-mode build into one self-contained page fragment for a
// claude.ai Artifact (the host wraps it in <html>/<head>/<body>).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist-artifact';
const assets = readdirSync(join(dir, 'assets'));
const js = assets.filter((f) => f.endsWith('.js'));
const css = assets.filter((f) => f.endsWith('.css'));
if (js.length !== 1) throw new Error(`expected one JS bundle, found: ${js.join(', ')}`);

const script = readFileSync(join(dir, 'assets', js[0]), 'utf8').replace(/<\/script/gi, '<\\/script');
const style = css.map((f) => readFileSync(join(dir, 'assets', f), 'utf8')).join('\n');
const icon = readFileSync('public/icon.svg', 'utf8');
const favicon = `data:image/svg+xml,${encodeURIComponent(icon)}`;

const page = `<title>PaintShooter</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="Paint pixel art from the inside out with a paint gun that circles the canvas. Don't seal yourself in.">
<link rel="icon" href="${favicon}">
<style>
${style}
</style>
<div id="app"></div>
<script type="module">
${script}
</script>
`;
writeFileSync(join(dir, 'paintshooter.html'), page);
console.log(`wrote ${dir}/paintshooter.html (${(page.length / 1024).toFixed(1)} KB)`);
