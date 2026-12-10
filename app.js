/* Vael — scroll motion.
   One loop reads the scroll position and writes CSS custom properties:
   --hp (hero), --rp (the sea scene), --sp (suites), --tp (table), --ap (arrival), --bp (book),
   --y on floating pictures and --v on headings with a ghost echo. --mx/--my follow the pointer
   over the sea scene. The CSS does all the moving.

   Smooth scrolling: with a mouse or trackpad, the wheel sets a target and the page eases toward
   it. The loop runs in the same frame as each step, so pinned scenes never lag behind the page.
   Keyboard, scrollbar, links and touch keep the browser's own scrolling.

   Positions are measured once (and again when the page changes size), never while scrolling,
   and a property is only written when its value changes. That keeps each frame cheap.
   Motion is off when the visitor asks for reduced motion (html gets .still). */
(() => {
'use strict';
const root = document.documentElement;
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let still = reduced.matches;
root.classList.toggle('still', still);
reduced.addEventListener('change', () => {
  still = reduced.matches;
  root.classList.toggle('still', still);
  if (still) stopGlide();
  measure(); update();
});

/* ---------- elements ---------- */
const hero = $('[data-hero]'), ridge = $('[data-ridge]'), suites = $('[data-suites]'), track = $('[data-track]');
const table = $('[data-table]'), arrival = $('[data-arrival]'), book = $('[data-book]');
const floats = $$('.tile');
const ghosts = $$('.ghost');
// a ghost heading counts as on screen whenever its section is
const ghostAreas = ghosts.map(g => g.closest('section') || g);
const wordsEl = $('[data-words]');

/* Break the paragraph into words so they can light up one by one. */
if (wordsEl) {
  wordsEl.innerHTML = wordsEl.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
}
const words = $$('.w', wordsEl || document);

/* ---------- measuring ---------- */
const pos = new Map();
// distance from the top of the page, ignoring transforms
const docTop = el => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
function measure() {
  if (suites && track) {
    const travel = Math.max(0, track.scrollWidth - innerWidth + 40);
    const narrow = innerWidth <= 760 || still;
    track.style.setProperty('--travel', travel + 'px');
    suites.style.height = narrow ? '' : (innerHeight + travel * 1.7 + 160) + 'px';
  }
  new Set([hero, ridge, suites, table, arrival, book, ...floats, ...ghostAreas]).forEach(el => {
    if (el) pos.set(el, { top: docTop(el), h: el.offsetHeight });
  });
}
addEventListener('resize', () => { measure(); update(); });
addEventListener('load', () => { measure(); update(); });
// pictures loading or fonts settling can shift the page; measure again when it does
new ResizeObserver(() => { measure(); update(); }).observe(document.body);

/* only touch the style when a value really changes */
const written = new WeakMap();
function set(el, name, val) {
  let m = written.get(el);
  if (!m) written.set(el, m = {});
  if (m[name] !== val) { m[name] = val; el.style.setProperty(name, val); }
}

/* ---------- the loop ---------- */
let lastY = scrollY, v = 0;
function update() {
  const y = scrollY, vh = innerHeight;
  v += (clamp(y - lastY, -70, 70) - v) * .22;
  lastY = y;
  if (Math.abs(v) < .05) v = 0;
  if (still) return;
  // progress of a tall pinned section: 0 when its top meets the top of the screen, 1 at its end
  const prog = el => { const q = pos.get(el); return q ? clamp((y - q.top) / Math.max(1, q.h - vh)) : 0; };
  if (hero) set(hero, '--hp', prog(hero).toFixed(4));
  if (ridge) set(ridge, '--rp', prog(ridge).toFixed(4));
  const wide = innerWidth > 760;
  if (suites && wide) set(suites, '--sp', prog(suites).toFixed(4));
  if (table && wide) { const tp = prog(table); set(table, '--tp', tp.toFixed(4)); lightWords(tp); }
  if (arrival) set(arrival, '--ap', clamp(prog(arrival) / .8).toFixed(4));
  if (book) { const q = pos.get(book); set(book, '--bp', clamp((y + vh - q.top) / (q.h + vh)).toFixed(4)); }
  const mid = vh / 2;
  floats.forEach(t => {
    const q = pos.get(t), c = q.top + q.h / 2 - y;
    if (c < -vh || c > vh * 2) return;
    set(t, '--y', ((c - mid) * Number(t.dataset.speed || 0)).toFixed(1) + 'px');
  });
  const vv = v.toFixed(1);
  ghosts.forEach((g, i) => {
    const q = pos.get(ghostAreas[i]);
    if (y + vh > q.top && y < q.top + q.h) set(g, '--v', vv);
  });
}

function lightWords(p) {
  const n = words.length, upto = clamp((p - .12) / .62) * n;
  words.forEach((w, i) => w.classList.toggle('on', i < upto));
}

/* ---------- smooth scrolling ---------- */
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
let target = scrollY, current = scrollY, gliding = false, lastT = 0, frame = 0;
function kick() { if (!frame) frame = requestAnimationFrame(tick); }
function tick(t) {
  frame = 0;
  if (gliding) {
    const dt = Math.min(64, t - lastT || 16);
    lastT = t;
    // ease toward the target; the same feel at any frame rate
    current += (target - current) * (1 - Math.exp(-dt / 115));
    if (Math.abs(target - current) < .4) { current = target; gliding = false; }
    scrollTo({ top: current, behavior: 'instant' });
  }
  update();
  if (gliding || v !== 0) kick();
}
function stopGlide() { gliding = false; target = current = scrollY; }
addEventListener('wheel', e => {
  if (still || !finePointer.matches || e.ctrlKey) return;               // pinch zoom stays native
  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;    // so does sideways scrolling
  if (e.target.closest?.('input, select, textarea')) return;
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1;
  if (!gliding) { target = current = scrollY; lastT = performance.now(); gliding = true; }
  target = clamp(target + e.deltaY * unit, 0, root.scrollHeight - innerHeight);
  kick();
}, { passive: false });
addEventListener('scroll', () => {
  if (gliding) {
    // our own step: the loop has already drawn this frame
    if (Math.abs(scrollY - current) < 2) return;
    stopGlide();   // the scrollbar or a key took over
  }
  update();
  if (v !== 0) kick();
}, { passive: true });

/* ---------- hero: five views, a card that works ---------- */
const video = $('[data-hero-video]');
const slides = $$('[data-slide]');
const views = [
  { title: 'The house at dusk', text: 'Tap to see the coast from five places.', nodes: [slides[0], video] },
  { title: 'The pool in the mist', text: 'Steam on warm water, forty-two metres up.', nodes: [slides[1]] },
  { title: 'The beach at blue hour', text: 'Lanterns are lit along the sand each evening.', nodes: [slides[2]] },
  { title: 'The columns at high tide', text: 'The sea runs right up to the basalt under the suites.', nodes: [slides[3]] },
  { title: 'The headland from above', text: 'The house sits at the very end of the land.', nodes: [slides[4]] }
];
const card = $('[data-card]'), cardN = $('[data-card-n]'), cardTitle = $('[data-card-title]'), cardText = $('[data-card-text]'), bar = $('[data-card-bar]');
let view = 0, timer = null, barAnim = null, heroOn = true;
const DWELL = 7000;
function show(i) {
  view = (i + views.length) % views.length;
  [...slides, video].forEach(n => n?.classList.remove('is-on'));
  views[view].nodes.forEach(n => n?.classList.add('is-on'));
  cardN.textContent = view + 1; cardTitle.textContent = views[view].title; cardText.textContent = views[view].text;
  if (view === 0) playHero(); else video?.pause();
  runBar();
}
function runBar() {
  clearTimeout(timer);
  barAnim?.cancel();
  if (still || !heroOn) return;
  barAnim = bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: DWELL, easing: 'linear', fill: 'forwards' });
  timer = setTimeout(() => show(view + 1), DWELL);
}
function playHero() {
  if (video?.classList.contains('is-ready') && heroOn && view === 0 && !document.hidden) video.play().catch(() => {});
}
card?.addEventListener('click', () => show(view + 1));
// the views only turn, and the clip only plays, while the hero is on screen
if (hero) new IntersectionObserver(([e]) => {
  heroOn = e.isIntersecting;
  if (heroOn) { runBar(); playHero(); } else { clearTimeout(timer); barAnim?.cancel(); video?.pause(); }
}, { threshold: .05 }).observe(hero);

/* ---------- the sea: the clip loops, the words rise, the layers follow the pointer ---------- */
const seaVideo = $('[data-ridge-video]');
const ridgePin = $('[data-ridge-pin]'), rocks = $('[data-rocks]');
let seaOn = false;
function playSea() {
  if (seaVideo?.classList.contains('is-ready') && seaOn && !document.hidden) seaVideo.play().catch(() => {});
}
if (ridge) {
  new IntersectionObserver(([e]) => {
    seaOn = e.isIntersecting;
    if (seaOn) playSea(); else seaVideo?.pause();
  }).observe(ridge);
  // start loading the clip a screen before it is needed
  new IntersectionObserver(([e], o) => {
    if (e.isIntersecting) { loadClip(seaVideo, playSea); o.disconnect(); }
  }, { rootMargin: '100% 0px' }).observe(ridge);
  // the words rise from behind the rocks once the scene is well in view
  new IntersectionObserver(([e], o) => {
    if (e.isIntersecting) { ridge.classList.add('is-in'); o.disconnect(); }
  }, { threshold: .3 }).observe(ridge);
}

// depth on a mouse or trackpad: --mx/--my ease toward the pointer, -1..1 from the centre
let mx = 0, my = 0, tx = 0, ty = 0, drifting = 0;
function drift() {
  mx += (tx - mx) * .07; my += (ty - my) * .07;
  const a = mx.toFixed(3), b = my.toFixed(3);
  [ridgePin, rocks].forEach(el => { if (el) { set(el, '--mx', a); set(el, '--my', b); } });
  drifting = Math.abs(tx - mx) + Math.abs(ty - my) > .002 ? requestAnimationFrame(drift) : 0;
}
if (ridgePin) {
  ridgePin.addEventListener('pointermove', e => {
    if (still || !finePointer.matches) return;
    tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
    if (!drifting) drifting = requestAnimationFrame(drift);
  });
  ridgePin.addEventListener('pointerleave', () => { tx = ty = 0; if (!drifting) drifting = requestAnimationFrame(drift); });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(timer); video?.pause(); seaVideo?.pause(); }
  else { runBar(); playHero(); playSea(); }
});

/* Clips load late and only when motion is on; the poster covers until then. */
function loadClip(vid, onReady) {
  if (!vid || vid.dataset.loaded || still) return;
  vid.dataset.loaded = '1';
  vid.addEventListener('loadeddata', () => { vid.classList.add('is-ready'); onReady?.(); }, { once: true });
  vid.src = vid.dataset.src;
  vid.load();
}
addEventListener('load', () => setTimeout(() => loadClip(video, playHero), 300));
const arrVideo = $('[data-arrival-video]');
if (arrVideo) new IntersectionObserver(([e]) => {
  if (e.isIntersecting) { loadClip(arrVideo, () => arrVideo.play().catch(() => {})); if (arrVideo.readyState > 2) arrVideo.play().catch(() => {}); }
  else arrVideo.pause();
}, { rootMargin: '60% 0px' }).observe(arrival);
// video elements stay hidden until a clip file exists
[video, seaVideo, arrVideo].forEach(vd => vd?.addEventListener('error', () => vd.classList.remove('is-ready')));

/* ---------- numbers count up once ---------- */
const nums = $$('[data-count]');
const countObs = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  countObs.unobserve(e.target);
  const to = Number(e.target.dataset.count);
  if (still || to < 2) { e.target.textContent = to; return; }
  const t0 = performance.now(), dur = 1600;
  const step = t => { const k = clamp((t - t0) / dur); e.target.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  e.target.textContent = '0'; requestAnimationFrame(step);
}), { threshold: .6 });
nums.forEach(n => countObs.observe(n));

/* ---------- booking form (demo only: nothing is sent) ---------- */
const form = $('[data-form]'), msg = $('[data-msg]');
if (form) {
  const today = new Date().toISOString().slice(0, 10);
  form.in.min = today; form.out.min = today;
  form.in.addEventListener('change', () => { form.out.min = form.in.value || today; });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const a = form.in.value, b = form.out.value;
    if (!a || !b) { msg.textContent = 'Choose your arrival and leaving dates.'; return; }
    const nights = Math.round((new Date(b) - new Date(a)) / 864e5);
    if (nights < 1) { msg.textContent = 'Leaving must be after arriving.'; return; }
    msg.textContent = `${nights} night${nights > 1 ? 's' : ''}, ${form.guests.value} guest${form.guests.value > 1 ? 's' : ''}. This is a concept page, so nothing was sent.`;
  });
}

/* first paint */
measure(); update(); show(0);
})();
