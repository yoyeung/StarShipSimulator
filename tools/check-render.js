// Renders the simulator headlessly at many moments of the flight and counts broken (NaN/infinite) pixels.
// pow() of a negative number is undefined in GLSL: some GPUs return NaN, and bloom then spreads one bad pixel over the
// whole screen as a flash or a black block. The software renderer used here hides that, so pow() is swapped for a strict version.
// Needs Playwright with Chromium.  Usage: node tools/check-render.js [t1,t2,...]   (mission seconds)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BASE = '/StarShipSimulator/'; // same sub-path as GitHub Pages
const TIMES = (process.argv[2] || '-10,3,40,90,141,160,300,374,389,1560,2330,25200,77730,80200,80300,80620,81066,81114,81125,81150').split(',').map(Number);
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const EXPOSE = '\n;window.__dbg={renderer,scene,camera,THREE,S,cam};';
const missing = [], errors = [];

const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, (u.startsWith(BASE) ? u.slice(BASE.length) : '\0') || 'index.html');
  if (u.includes('\0') || !u.startsWith(BASE) || !f.startsWith(ROOT) || !fs.existsSync(f)) { missing.push(u); r.writeHead(404); return r.end(); }
  let d = fs.readFileSync(f);
  if (u.endsWith('js/main.js')) d = d.toString() + EXPOSE;
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d);
}).listen(0);

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 380 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const o = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (s, src) {
      if (/\bpow\s*\(/.test(src) && /precision highp int;/.test(src)) src = src.replace(/\bpow\s*\(/g, 'spow(').replace(/precision highp int;/, `precision highp int;
float spow(float x,float y){return x<0.?uintBitsToFloat(0x7fc00000u):pow(x,y);}
vec3 spow(vec3 x,vec3 y){return vec3(spow(x.x,y.x),spow(x.y,y.y),spow(x.z,y.z));}
vec2 spow(vec2 x,vec2 y){return vec2(spow(x.x,y.x),spow(x.y,y.y));}`);
      return o.call(this, s, src);
    };
  });
  await page.goto(`http://localhost:${server.address().port}${BASE}?still=1&q=1`);
  await page.waitForFunction(() => window.__sim && window.__dbg, null, { timeout: 90000 });
  let bad = 0;
  for (const t of TIMES) {
    const n = await page.evaluate(t => {
      const { renderer, scene, camera, THREE, S, cam } = window.__dbg, W = 640, H = 380, out = [];
      const rt = window.__rt ??= new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, samples: 4 }), buf = window.__buf ??= new Float32Array(W * H * 4);
      for (let i = 0; i < 4; i++) {
        S.director = true; window.__sim.seek(t + i * .05); cam.az += i * .7; S.director = false; window.__sim.render(t + i * .05);
        renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); renderer.setRenderTarget(null);
        let n = 0; for (const v of buf) if (!Number.isFinite(v)) n++;
        out.push(n);
      }
      return Math.max(...out);
    }, t);
    if (n) bad++;
    console.log(`T${t < 0 ? '' : '+'}${t}s  broken values: ${n}`);
  }
  console.log(`missing files: ${missing.filter(u => !u.endsWith('favicon.ico')).join(', ') || 'none'}\npage errors: ${errors.join(' | ') || 'none'}`);
  await browser.close(); server.close();
  process.exit(bad || errors.length || missing.some(u => !u.endsWith('favicon.ico')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
