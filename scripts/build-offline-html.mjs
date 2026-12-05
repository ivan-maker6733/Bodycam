import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const rootDir = path.resolve(import.meta.dirname, '..');
const distAssetsDir = path.join(rootDir, 'dist', 'assets');

// 1. Build Vite CSS once if not already present or fresh
execSync('npx vite build', { cwd: rootDir, stdio: 'inherit' });

const cssFiles = fs
  .readdirSync(distAssetsDir)
  .filter((f) => f.endsWith('.css'))
  .sort();

if (cssFiles.length === 0) {
  throw new Error('No compiled CSS found in dist/assets');
}

const cssBundle = cssFiles
  .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
  .join('\n');

// 2. Bundle React + Three.js + game engine into a single self-contained IIFE (works offline & file:// on iPad)
const jsResult = await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  platform: 'browser',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  loader: {
    '.css': 'empty',
  },
  write: false,
});

const rawJs = jsResult.outputFiles[0]?.text ?? '';
if (!rawJs) {
  throw new Error('esbuild produced an empty JS bundle');
}

// Escape closing script tags inside JS payload safely
const safeJs = rawJs.replace(/<\/script/gi, '<\\/script');

const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="BodyCam EW" />
    <meta name="theme-color" content="#090b0d" />
    <title>BodyCam: Endless Warfare — Offline iPad</title>
    <style>
${cssBundle}
    </style>
  </head>
  <body data-state="title" class="bg-[#090b0d] text-[#e5e7eb] overflow-hidden select-none">
    <div id="root"></div>
    <script>window.__OFFLINE_SINGLE_FILE__ = true;</script>
    <script>
${safeJs}
    </script>
  </body>
</html>
`;

const forbidden = ['cdn.jsdelivr', 'fonts.googleapis', 'fonts.gstatic', 'type="module"'];
for (const token of forbidden) {
  if (html.includes(token)) {
    throw new Error(`Offline bundle check failed: found forbidden token "${token}"`);
  }
}

for (const oldName of ['bodycam-endless-warfare-offline.html', 'bodycam-cqb-protocol.html']) {
  const oldPath = path.join(rootDir, 'public', oldName);
  if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  const oldDistPath = path.join(rootDir, 'dist', oldName);
  if (fs.existsSync(oldDistPath)) fs.unlinkSync(oldDistPath);
}

const outPath = path.join(rootDir, 'public', 'BODYCAM_OFFLINE.html');
fs.writeFileSync(outPath, html, 'utf8');
// Re-sync production dist/ & Workbox sw.js precache manifest with the final BODYCAM_OFFLINE.html hash
execSync('npx vite build', { cwd: rootDir, stdio: 'inherit' });
console.log(`Generated offline single-file HTML: ${path.relative(rootDir, outPath)} (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB)`);
