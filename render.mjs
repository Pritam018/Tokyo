#!/usr/bin/env node
// Renders the short frame by frame in headless Chromium and encodes it with ffmpeg.
//   node render.mjs                           whole video -> out/tokyo_flood_2k60.mp4
//   node render.mjs --chunk 3 --chunks 20     one silent part -> out/parts/part_003.mp4
//   node render.mjs --merge                   join the parts and add the sound mix
//   node render.mjs --stills 1,8.5,30         PNG previews at those seconds
// Options: --width 1440 --fps 60 --crf 17 --gpu (use your graphics card instead of software GL)
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : args[i + 1]; };
const flag = name => args.includes('--' + name);
const width = +opt('width', 1440), height = Math.round(width * 16 / 9 / 2) * 2, fps = +opt('fps', 60), crf = opt('crf', '17');
const out = path.join(root, 'out'), parts = path.join(out, 'parts');
const DURATION = 52.5, total = Math.round(DURATION * fps);
mkdirSync(parts, { recursive: true });

function merge() {
  const list = readdirSync(parts).filter(f => /^part_\d+\.mp4$/.test(f)).sort();
  if (!list.length) throw new Error('No parts found in out/parts');
  const expected = +opt('chunks', list.length);
  if (list.length !== expected) throw new Error(`Expected ${expected} parts, found ${list.length}`);
  writeFileSync(path.join(parts, 'list.txt'), list.map(f => `file '${f}'`).join('\n'));
  const final = path.join(out, 'tokyo_flood_2k60.mp4');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(parts, 'list.txt'), '-i', path.join(root, 'audio', 'mix.wav'),
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', '-shortest', final], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg merge failed');
  console.log('Done:', final);
}

async function openPage() {
  const { chromium } = await import('playwright');
  const gpu = flag('gpu');
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--ignore-gpu-blocklist', '--allow-file-access-from-files', ...(gpu ? ['--use-angle=default', '--enable-gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
  });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.setDefaultTimeout(0);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root, 'scene', 'index.html')).href + `?w=${width}&h=${height}`);
  if (!(await page.evaluate(() => window.ready === true))) { await browser.close(); throw new Error('Scene failed to load: ' + errors.join('; ')); }
  const grab = (t, type) => page.evaluate(([t, type]) => { window.renderFrame(t); return document.getElementById('c').toDataURL(type, 0.95).split(',')[1]; }, [t, type])
    .then(s => Buffer.from(s, 'base64'));
  return { browser, grab, errors };
}

async function renderRange(first, last, file) {
  const { browser, grab, errors } = await openPage();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-g', String(fps * 2), '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', file],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((res, rej) => { ff.on('error', rej); ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg exited ' + c))); });
  const start = Date.now();
  for (let f = first; f < last; f++) {
    const jpg = await grab(f / fps, 'image/jpeg');
    if (errors.length) throw new Error(errors.join('; '));
    if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
    const n = f - first + 1;
    if (n % 30 === 0 || f === last - 1) console.log(`frame ${n}/${last - first}  ${((Date.now() - start) / n / 1000).toFixed(2)} s/frame`);
  }
  ff.stdin.end();
  await closed;
  await browser.close();
}

if (flag('merge')) merge();
else if (opt('stills')) {
  const { browser, grab, errors } = await openPage();
  for (const t of opt('stills').split(',').map(Number)) {
    writeFileSync(path.join(out, `still_${t.toFixed(2)}.png`), await grab(t, 'image/png'));
    if (errors.length) throw new Error(errors.join('; '));
    console.log('still', t);
  }
  await browser.close();
} else if (opt('chunk') !== undefined) {
  const i = +opt('chunk'), n = +opt('chunks', 1);
  await renderRange(Math.floor(total * i / n), Math.floor(total * (i + 1) / n), path.join(parts, `part_${String(i).padStart(3, '0')}.mp4`));
} else {
  if (!existsSync(path.join(root, 'audio', 'mix.wav'))) throw new Error('audio/mix.wav is missing');
  await renderRange(0, total, path.join(parts, 'part_000.mp4'));
  args.push('--chunks', '1');
  merge();
}
