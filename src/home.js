// Pattern picker: hover previews, selection stays.
for (const f of $$('.terms')) {
  const [name, text] = $('.say', f).children;
  const show = l => { name.textContent = l.textContent.trim(); text.textContent = l.dataset.d; };
  const chosen = () => show($('label:has(:checked)', f));
  f.onchange = chosen;
  if (matchMedia('(hover:hover)').matches) {
    f.onpointerover = e => { const l = e.target.closest('.pick label'); if (l) show(l); };
    $('.pick', f).onpointerleave = chosen;
  }
}
const q = $('[name=q]');
if (q) {
  const rows = $$('.row');
  const run = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const r of rows) n += !(r.hidden = !words.every(w => r.dataset.t.includes(w)));
    live.textContent = $('#none').textContent = n ? '' : 'No skill matches that. Try a broader word';
    history.replaceState(null, '', q.value ? '?q=' + encodeURIComponent(q.value) : location.pathname);
  };
  q.value = new URLSearchParams(location.search).get('q') || '';
  q.oninput = run;
  if (q.value) run();
}

// Hero: a real discrete-event queue. Poisson arrivals, 8 workers, exponential service.
// One square is one request, and every readout is measured from the squares.
const WORKERS = 8, SERVICE = .2, LIMIT = 32, WINDOW = 2, FLIGHT = .45;
const cv = $('canvas'), cx = cv.getContext('2d'), hero = $('.hero');
const load = $('#load'), shed = $('#shed'), play = $('#play');
const out = Object.fromEntries(['rps', 'wait', 'p95', 'drop'].map(k => [k, $('#' + k)]));
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const exp = mean => -Math.log(1 - Math.random()) * mean;
let W, H, P, S, X, t = 0, next = 0, heat = 0, seen = true, paused = still, raf = 0, last = 0, tick = 0;
let air = [], queue = [], busy = Array(WORKERS).fill(null), gone = [], done = [], drops = [];

function size() {
  const d = Math.min(devicePixelRatio || 1, 2);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
  P = H / WORKERS; S = Math.min(P - 5, 22); X = Math.round(W * (W < 700 ? .84 : .86));
}
// The line snakes up and down so each step forward is one short move.
const slot = i => { const c = i / WORKERS | 0, r = i % WORKERS; return [X - 28 - (c + 1) * P, (c % 2 ? WORKERS - 1 - r : r) * P + (P - S) / 2]; };
const reject = r => { drops.push(t); r.vy = 0; r.lost = 1; r.vx = -40 - Math.random() * 160; gone.push(r); };

function step(dt) {
  t += dt;
  const rate = +load.value;
  if (next > t + 2 / rate) next = t + exp(1 / rate);
  while (next <= t) {
    const y = Math.random() * (H - S);
    air.push({ at: next + FLIGHT, x: -S, y, y0: y, a: 1 });
    next += exp(1 / rate);
  }
  // A request flies in, then joins the line (or is turned away) the moment it lands.
  const tail = slot(queue.length);
  for (const r of air) { const p = Math.min(1, 1 - (r.at - t) / FLIGHT); r.x = -S + (tail[0] + S) * p; r.y = r.y0 + (tail[1] - r.y0) * p ** 4; }
  while (air.length && air[0].at <= t) { const r = air.shift(); if (shed.checked && queue.length >= LIMIT) reject(r); else queue.push(r); }
  if (shed.checked) while (queue.length > LIMIT) reject(queue.pop());
  for (let i = 0; i < WORKERS; i++) {
    const r = busy[i];
    if (r && r.end <= t) { done.push([t, r.end - r.at]); r.out = 1; gone.push(r); busy[i] = null; }
    if (!busy[i] && queue.length) { busy[i] = queue.shift(); busy[i].end = t + exp(SERVICE); }
  }
  while (done.length && done[0][0] < t - WINDOW) done.shift();
  while (drops.length && drops[0] < t - WINDOW) drops.shift();
  const k = 1 - Math.exp(-dt * 48);
  const ease = (r, x, y) => { r.x += (x - r.x) * k; r.y += (y - r.y) * k; };
  queue.forEach((r, i) => ease(r, ...slot(i)));
  busy.forEach((r, i) => r && ease(r, X, i * P + (P - S) / 2));
  gone = gone.filter(r => {
    if (r.out) r.x += 900 * dt;
    else { r.x += r.vx * dt; r.vy += 1500 * dt; r.y += r.vy * dt; r.a -= dt * 1.8; }
    return r.x < W + S && r.y < H && r.a > 0;
  });
}
const p95 = () => { const v = done.map(d => d[1]).sort((a, b) => a - b); return v.length ? v[Math.ceil(v.length * .95) - 1] : 0; };

const STOPS = [[11, 81, 87], [138, 82, 0], [176, 40, 26]];
function paint() {
  cx.clearRect(0, 0, W, H);
  cx.lineWidth = 1.5; cx.strokeStyle = '#ffffff80';
  for (let i = 0; i < WORKERS; i++) { cx.beginPath(); cx.roundRect(X - 4, i * P + (P - S) / 2 - 1.5, S + 8, S + 3, 5); cx.stroke(); }
  if (shed.checked) {
    const x = X - 28 - LIMIT / WORKERS * P - (P - S) / 2 - 1;
    cx.setLineDash([4, 5]); cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, H); cx.stroke(); cx.setLineDash([]);
  }
  const box = r => { if (r.x < -S) return; cx.beginPath(); cx.roundRect(r.x, r.y, S, S, 4); r.lost ? cx.stroke() : cx.fill(); };
  cx.fillStyle = '#ffffffd0'; air.forEach(box); queue.forEach(box);
  cx.fillStyle = '#fff'; busy.forEach(r => r && box(r));
  cx.strokeStyle = '#fff';
  for (const r of gone) { cx.globalAlpha = Math.max(0, r.a); box(r); }
  cx.globalAlpha = 1;
}
function read(snap) {
  const l = p95();
  out.wait.textContent = queue.length.toLocaleString('en-US');
  out.p95.textContent = l < 1 ? Math.round(l * 1000) + ' ms' : l.toFixed(1) + ' s';
  out.drop.textContent = Math.round(drops.length / WINDOW) + '/s';
  const goal = Math.min(1, Math.max(0, (Math.max(l, queue.length / 40) - 1.6) / 2.6));
  heat = snap ? goal : heat + (goal - heat) * .18;
  const [a, b] = heat < .5 ? [0, heat * 2] : [1, heat * 2 - 1];
  hero.style.setProperty('--field', `rgb(${STOPS[a].map((v, i) => Math.round(v + (STOPS[a + 1][i] - v) * b))})`);
}
function frame(now) {
  raf = 0;
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  step(dt); paint();
  if (now - tick > 120) { tick = now; read(); }
  go();
}
const go = () => { if (!raf && !paused && seen && !document.hidden) raf = requestAnimationFrame(frame); };
const warm = s => { for (let i = 0; i < s * 60; i++) step(1 / 60); paint(); read(true); };
const label = () => { play.lastElementChild.textContent = paused ? 'Play' : 'Pause'; };
const touched = () => { out.rps.textContent = load.value + ' requests/s'; if (paused) warm(6); };

size(); touched(); if (!paused) warm(2); label();
load.oninput = shed.onchange = touched;
play.onclick = () => { paused = !paused; last = 0; label(); go(); };
new ResizeObserver(() => { size(); paint(); }).observe(cv);
new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = 0; go(); }).observe(cv);
document.onvisibilitychange = () => { last = 0; go(); };
