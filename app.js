/* Vael — scroll motion.
   One loop reads the scroll position and writes CSS custom properties
   (--hp, --sp, --tp, --ap, --bp, --y, --v). The CSS does all the moving.
   Motion is off when the visitor asks for reduced motion (html gets .still). */
(() => {
'use strict';
const root = document.documentElement;
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let still = reduced.matches;
const setStill = () => { still = reduced.matches; root.classList.toggle('still', still); measure(); update(true); };
reduced.addEventListener('change', setStill);
root.classList.toggle('still', still);

/* ---------- elements ---------- */
const hero = $('[data-hero]'), suites = $('[data-suites]'), track = $('[data-track]');
const table = $('[data-table]'), arrival = $('[data-arrival]'), book = $('[data-book]');
const tiles = $$('.tile');
const wordsEl = $('[data-words]');

/* Break the paragraph into words so they can light up one by one. */
if (wordsEl) {
  wordsEl.innerHTML = wordsEl.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
}
const words = $$('.w', wordsEl || document);

/* ---------- measuring ---------- */
function measure() {
  if (!suites || !track) return;
  const travel = Math.max(0, track.scrollWidth - innerWidth + 40);
  const narrow = innerWidth <= 760 || still;
  track.style.setProperty('--travel', travel + 'px');
  suites.style.height = narrow ? '' : (innerHeight + travel * 1.7 + 160) + 'px';
}
addEventListener('resize', () => { measure(); update(true); });
addEventListener('load', () => { measure(); update(true); });

/* progress of a tall pinned section: 0 when its top meets the top of the screen, 1 at its end */
const prog = el => clamp((scrollY - el.offsetTop) / Math.max(1, el.offsetHeight - innerHeight));

/* ---------- the loop ---------- */
let lastY = scrollY, v = 0, queued = false;
function update(force) {
  queued = false;
  const y = scrollY;
  const d = y - lastY; lastY = y;
  v += (clamp(d, -70, 70) - v) * .22;
  if (Math.abs(v) < .05) v = 0;
  root.style.setProperty('--v', still ? '0' : v.toFixed(2));
  if (!still) {
    if (hero) hero.style.setProperty('--hp', prog(hero).toFixed(4));
    if (suites && innerWidth > 760) suites.style.setProperty('--sp', prog(suites).toFixed(4));
    if (table && innerWidth > 760) { table.style.setProperty('--tp', prog(table).toFixed(4)); lightWords(prog(table)); }
    if (arrival) arrival.style.setProperty('--ap', clamp(prog(arrival) / .8).toFixed(4));
    if (book) book.style.setProperty('--bp', clamp((y + innerHeight - book.offsetTop) / (book.offsetHeight + innerHeight)).toFixed(4));
    const mid = innerHeight / 2;
    tiles.forEach(t => {
      const r = t.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) return;
      const off = (r.top + r.height / 2 - mid) * Number(t.dataset.speed || 0);
      t.style.setProperty('--y', off.toFixed(1) + 'px');
    });
  }
  // keep running while the ghost is still settling
  if (v !== 0) queue();
}
function queue() { if (!queued) { queued = true; requestAnimationFrame(() => update()); } }
addEventListener('scroll', () => { update(); queue(); }, { passive: true });

function lightWords(p) {
  const n = words.length, upto = clamp((p - .12) / .62) * n;
  words.forEach((w, i) => w.classList.toggle('on', i < upto));
}

/* ---------- hero: three views, a card that works ---------- */
const views = [
  { title: 'The house at dusk', text: 'Tap to see the coast from three places.', nodes: () => [$('[data-slide]'), $('[data-hero-video]')] },
  { title: 'The pool in the mist', text: 'Steam on warm water, forty-two metres up.', nodes: () => [$$('[data-slide]')[1]] },
  { title: 'The beach at blue hour', text: 'Lanterns are lit along the sand each evening.', nodes: () => [$$('[data-slide]')[2]] }
];
const card = $('[data-card]'), cardN = $('[data-card-n]'), cardTitle = $('[data-card-title]'), cardText = $('.card-text'), bar = $('[data-card-bar]');
const video = $('[data-hero-video]');
let view = 0, timer = null, barAnim = null;
const DWELL = 7000;
function show(i) {
  view = (i + views.length) % views.length;
  $$('[data-slide], [data-hero-video]').forEach(n => n.classList.remove('is-on'));
  views[view].nodes().forEach(n => n && n.classList.add('is-on'));
  cardN.textContent = view + 1; cardTitle.textContent = views[view].title; cardText.textContent = views[view].text;
  runBar();
}
function runBar() {
  clearTimeout(timer);
  barAnim?.cancel();
  if (still) return;
  barAnim = bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: DWELL, easing: 'linear', fill: 'forwards' });
  timer = setTimeout(() => show(view + 1), DWELL);
}
card?.addEventListener('click', () => show(view + 1));
// pause the auto-advance when the hero is off screen or the tab is hidden
const heroSeen = new IntersectionObserver(([e]) => {
  if (!e.isIntersecting) { clearTimeout(timer); barAnim?.pause(); video?.pause(); }
  else { runBar(); if (video?.classList.contains('is-ready') && view === 0) video.play().catch(() => {}); }
}, { threshold: .1 });
if (hero) heroSeen.observe(hero);
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(timer); video?.pause(); } else runBar(); });

/* Clips load late and only when motion is on; the poster covers until then. */
function loadClip(vid, onReady) {
  if (!vid || vid.dataset.loaded || still) return;
  vid.dataset.loaded = '1';
  vid.addEventListener('loadeddata', () => { vid.classList.add('is-ready'); onReady?.(); }, { once: true });
  vid.src = vid.dataset.src;
  vid.load();
}
addEventListener('load', () => setTimeout(() => loadClip(video, () => { if (view === 0) video.play().catch(() => {}); }), 600));
const arrVideo = $('[data-arrival-video]');
if (arrVideo) new IntersectionObserver(([e]) => {
  if (e.isIntersecting) { loadClip(arrVideo, () => arrVideo.play().catch(() => {})); if (arrVideo.readyState > 2) arrVideo.play().catch(() => {}); }
  else arrVideo.pause();
}, { rootMargin: '60% 0px' }).observe(arrival);
// video elements stay hidden until a clip file exists
[video, arrVideo].forEach(vd => vd?.addEventListener('error', () => vd.classList.remove('is-ready')));
video?.addEventListener('loadeddata', () => { video.classList.toggle('is-on', view === 0); });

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
measure(); update(true); show(0);
if (still) runBar();
})();
