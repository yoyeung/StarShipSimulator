import { EVENTS, CHAPTERS, T_START, T_END, T0, SOURCES, DEPLOY } from './data.js';
import * as TR from './trajectory.js';
import { enginePositions } from './models.js';
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SLUG = ['ascent', 'booster-return', 'insertion', 'deploy', 'orbit', 'deorbit', 'entry', 'ship-catch'];
// language: both versions of the fixed text are in index.html and CSS shows one; text built here goes through L
export const isEn = () => document.documentElement.lang === 'en', L = (zh, en) => isEn() ? en : zh;
const evName = e => L(e.name, e.en[0]), evText = e => L(e.text, e.en[1]);
export const clock = t => { const a = Math.abs(Math.trunc(t)), p = x => String(x).padStart(2, '0'); return (t < 0 ? 'T-' : 'T+') + p(Math.floor(a / 3600)) + ':' + p(Math.floor(a / 60) % 60) + ':' + p(a % 60); };
// piecewise-linear scrubber
const sumW = CHAPTERS.reduce((a, c) => a + c.w, 0), segs = []; { let x = 0; CHAPTERS.forEach((c, i) => { const e = CHAPTERS[i + 1]?.t ?? T_END; segs.push({ a: c.t, b: e, x0: x / sumW, x1: (x + c.w) / sumW }); x += c.w; }); }
const toX = t => { const s = segs.find(s => t < s.b) || segs.at(-1); return s.x0 + (s.x1 - s.x0) * clamp((t - s.a) / (s.b - s.a), 0, 1); };
const toT = x => { const s = segs.find(s => x < s.x1) || segs.at(-1); return s.a + (s.b - s.a) * clamp((x - s.x0) / (s.x1 - s.x0), 0, 1); };
const fmt = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

export function initUI(api, live) {
  const { S } = api, NS = 'http://www.w3.org/2000/svg';
  // engine diagrams
  const dots = (id, kind) => { const k = kind === 'booster' ? 5 : 4.6; $(id).setAttribute('viewBox', `${-k} ${-k} ${2 * k} ${2 * k}`); return enginePositions(kind).map(p => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', p.x); c.setAttribute('cy', p.z); c.setAttribute('r', kind === 'booster' ? .5 : p.type ? 1.05 : .72); $(id).append(c); return c; }); };
  const bd = dots('bEng', 'booster'), sd = dots('sEng', 'ship');
  // scrubber: altitude silhouette, chapters, event ticks
  const alt = fn => Array.from({ length: 401 }, (_, i) => { const x = i / 400, h = Math.max(0, fn(toT(x))); return [x * 1000, 44 - 42 * Math.pow(h / 280000, .5)]; });
  const path = p => 'M0,44L' + p.map(q => q.map(v => v.toFixed(1)).join(',')).join('L') + 'L1000,44Z';
  $('altS').setAttribute('d', path(alt(t => TR.shipState(t).h))); $('altB').setAttribute('d', path(alt(t => t < 389 ? TR.boosterState(t).h : 0)));
  $('chap').innerHTML = segs.map((s, i) => `<button type="button" id="ch-${SLUG[i]}" style="width:${(s.x1 - s.x0) * 100}%" data-t="${s.a}">${L(CHAPTERS[i].name, CHAPTERS[i].en)}</button>`).join('');
  $('ticks').innerHTML = EVENTS.map(e => `<i style="left:${toX(e.t) * 100}%"></i>`).join('');
  const chapBtns = [...$('chap').children]; chapBtns.forEach(b => b.onclick = () => { api.seek(+b.dataset.t + .01); play(true); });
  const track = $('track'); let drag = false; const at = e => { const r = track.getBoundingClientRect(); api.seek(toT(clamp((e.clientX - r.left) / r.width, 0, .99999))); upd(); };
  track.addEventListener('pointerdown', e => { drag = true; track.setPointerCapture(e.pointerId); at(e); }); track.addEventListener('pointermove', e => drag && at(e)); for (const n of ['pointerup', 'pointercancel']) track.addEventListener(n, () => drag = false);
  track.addEventListener('keydown', e => { const d = { ArrowLeft: -.004, ArrowRight: .004, PageDown: -.04, PageUp: .04 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); api.seek(toT(clamp(toX(S.t) + d, 0, .99999))); upd(); } });
  // transport
  const play = v => { if (v && S.t >= T_END - .1) api.seek(T_START); S.playing = v; sync(); };
  const step = d => { const i = EVENTS.findIndex(e => e.t > S.t + (d > 0 ? .5 : -2.5)), k = d > 0 ? i : (i < 0 ? EVENTS.length : i) - 1; const e = d > 0 ? EVENTS[k < 0 ? EVENTS.length - 1 : k] : EVENTS[Math.max(0, k)]; api.seek(e.t); upd(); };
  $('play').onclick = () => play(!S.playing); $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  $('rate').onchange = e => { S.mode = e.target.value === 'auto' ? 'auto' : +e.target.value; };
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => b.dataset.view === 'auto' ? api.director(true) : api.view(b.dataset.view));
  $('zin').onclick = () => api.zoom(-.5); $('zout').onclick = () => api.zoom(.5);
  $('lines').onclick = () => { S.lines = !S.lines; sync(); }; $('sound').onclick = () => { S.sound = !S.sound; sync(); };
  $('full').onclick = () => { try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); } catch { /* not offered in this frame */ } }; if (!document.fullscreenEnabled) $('full').hidden = true;
  const dlg = $('info'); $('open').onclick = () => { dlg.hidden = false; $('close').focus(); }; $('close').onclick = () => { dlg.hidden = true; $('open').focus(); };
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { dlg.hidden = true; return; } if (/SELECT|INPUT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
    const k = { ' ': () => play(!S.playing), ArrowLeft: () => step(-1), ArrowRight: () => step(1), 1: () => api.director(true), 2: () => api.view('ship'), 3: () => api.view('booster'), 4: () => api.view('tower'), 5: () => api.view('earth'), '+': () => api.zoom(-.4), '=': () => api.zoom(-.4), '-': () => api.zoom(.4) }[e.key];
    if (k && !(e.key === ' ' && e.target.tagName === 'BUTTON')) { e.preventDefault(); k(); }
  });
  const hash = () => { const i = SLUG.indexOf(location.hash.slice(1)); if (i >= 0) api.seek(segs[i].a + .01); }; addEventListener('hashchange', () => { hash(); sync(); });
  let cur = null;
  // everything that depends on the language
  function words() {
    const en = isEn(), mark = { o: L('SpaceX 官方', 'SpaceX'), t: L('報導／追蹤', 'Press / trackers'), m: L('本頁模型', 'This model') };
    document.title = L('星艦第 16 次試飛模擬器', 'Starship Flight 16 simulator'); chapBtns.forEach((b, i) => { b.textContent = L(CHAPTERS[i].name, CHAPTERS[i].en); });
    document.querySelectorAll('[data-en]').forEach(e => { for (const k of ['aria-label', 'title']) if (e.hasAttribute(k)) { e.dataset.zh ??= e.getAttribute(k); e.setAttribute(k, en ? e.dataset.en : e.dataset.zh); } });
    [...$('rate').options].forEach(o => { if (o.dataset.e) { o.dataset.z ??= o.textContent; o.textContent = en ? o.dataset.e : o.dataset.z; } });
    $('lang').textContent = en ? '中文' : 'EN'; $('lang').setAttribute('aria-label', en ? '轉用繁體中文' : 'Switch to English'); $('lang').lang = en ? 'zh-Hant-HK' : 'en';
    $('tl').innerHTML = EVENTS.map(e => `<tr><td class="num"><button type="button" data-seek="${e.t}">${clock(e.t)}</button></td><td>${evName(e)}</td><td class="mut">${mark[e.src]}</td></tr>`).join('');
    $('src').innerHTML = SOURCES.map(s => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.name[+en]}</a><span>${s.use[+en]}</span></li>`).join(''); cur = null;
  }
  $('lang').onclick = () => { document.documentElement.lang = isEn() ? 'zh-Hant-HK' : 'en'; try { localStorage.setItem('ft16.lang', isEn() ? 'en' : 'zh'); } catch { /* storage may be blocked in a frame */ } words(); sync(); };
  $('tl').onclick = e => { const b = e.target.closest('[data-seek]'); if (b) { api.seek(+b.dataset.seek); dlg.hidden = true; } };

  const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  function upd() {
    const t = S.t, X = live.X; if (!X) return; set('clock', clock(t));
    const u = new Date(T0 + t * 1000), hk = new Date(u.getTime() - 6 * 36e5), p = x => String(x).padStart(2, '0'); set('utc', L(`德州時間 12 月 ${hk.getUTCDate()} 日 `, `Texas time, ${hk.getUTCDate()} Dec `) + `${p(hk.getUTCHours())}:${p(hk.getUTCMinutes())}`);
    let i = EVENTS.length - 1; while (i && EVENTS[i].t > t + .01) i--; if (cur !== i) { cur = i; set('evName', evName(EVENTS[i])); set('evText', evText(EVENTS[i])); }
    const nx = EVENTS[i + 1]; set('evNext', nx ? L(`下一步：${nx.name}（${clock(nx.t)}）`, `Next: ${nx.en[0]} (${clock(nx.t)})`) : L('任務完成', 'Mission complete'));
    const f = toX(t) * 100; $('head').style.left = f + '%'; $('fill').style.width = f + '%'; track.setAttribute('aria-valuetext', clock(t) + ' ' + evName(EVENTS[i])); track.setAttribute('aria-valuenow', Math.round(f)); chapBtns.forEach((b, k) => b.classList.toggle('on', t >= segs[k].a && t < segs[k].b));
    const caught = t > 389.2, b = X.b, s = X.s; set('bSpd', caught ? '0' : fmt(t < 0 ? 0 : b.v * 3.6)); set('bAlt', fmt(Math.max(0, (t < 0 ? 0 : b.h) / 1000), b.h < 1e5 ? 1 : 0));
    set('sSpd', fmt(t < 0 || t > 81129.3 ? 0 : s.v * 3.6)); set('sAlt', fmt(Math.max(0, (t < 0 ? 0 : t < 140 ? b.h : s.h) / 1000), s.h < 1e5 ? 1 : 0));
    set('bSt', t < 0 ? L('等候點火', 'Awaiting ignition') : caught ? L('已被塔架接住', 'Caught by the tower') : live.be.length ? eng(live.be.length) : L('無動力滑翔', 'Coasting')); const od = TR.orbitsDone(t), dep = t < DEPLOY.t0 ? 0 : Math.min(24, 1 + Math.floor((t - DEPLOY.t0) / (DEPLOY.t1 - DEPLOY.t0) * 23));
    set('sSt', t < 139.5 ? L('與助推器相連', 'Attached to booster') : t > 81129.3 ? L('已被塔架接住', 'Caught by the tower') : live.se.length ? eng(live.se.length) : t >= DEPLOY.t0 && t < DEPLOY.t1 + 60 ? L(`已放出 ${dep}／24 顆衛星`, `${dep} of 24 satellites out`) : t > 1576 && t < 79801 ? L(`軌道第 ${Math.floor(od) + 1} 圈`, `Orbit ${Math.floor(od) + 1}`) : t > 79801 && s.mach > 1 ? L('馬赫 ', 'Mach ') + fmt(s.mach, 1) : L('無動力滑翔', 'Coasting'));
    bd.forEach((c, k) => c.classList.toggle('lit', live.be.includes(k))); sd.forEach((c, k) => c.classList.toggle('lit', live.se.includes(k)));
    $('bProp').style.width = clamp(b.prop / 3650 * 100, 0, 100) + '%'; $('sProp').style.width = clamp(s.prop / 1600 * 100, 0, 100) + '%'; $('boxB').classList.toggle('dim', t > 480);
    const r = S.rate, on = S.playing; set('rnow', !on ? L('已暫停', 'Paused') : r < 1.95 && r > .95 && r % 1 < .06 ? L('實時', 'Real time') : (r >= 10 ? fmt(Math.round(r)) : fmt(r, 1)) + L(' 倍速', '× speed'));
    const [la, lo] = TR.latlon(X.sc); set('pos', `${Math.abs(la).toFixed(1)}°${la < 0 ? 'S' : 'N'} ${Math.abs(lo).toFixed(1)}°${lo < 0 ? 'W' : 'E'}`);
  }
  const eng = n => L(`${n} 台引擎運作`, n === 1 ? '1 engine lit' : `${n} engines lit`);
  function sync() {
    $('play').textContent = S.playing ? L('暫停', 'Pause') : L('播放', 'Play'); $('play').setAttribute('aria-pressed', S.playing); $('rate').value = String(S.mode);
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === 'auto' ? S.director : !S.director && b.dataset.view === S.target)); $('lines').setAttribute('aria-pressed', S.lines); $('sound').setAttribute('aria-pressed', S.sound); upd();
  }
  words(); return { update: upd, sync, hash };
}
