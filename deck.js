/* deck.js: sideways deck behaviour (F1, from .team/design/premium-sideways-wheel.html, 2026-12-19). */
(function () {
  var root = document.documentElement;
  function byHash(h) {
    if (!h || h.length < 2) return null;
    try { return document.getElementById(decodeURIComponent(h.slice(1))); } catch (err) { return null; }
  }
  function motionOK() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: no-preference)').matches); }
  function showBlocks(s) { if (s) [].forEach.call(s.querySelectorAll('.reveal'), function (el) { el.classList.add('in'); }); }

  var order = ['system', 'light', 'dark'], t = 2, b = document.getElementById('themeBtn');
  b.addEventListener('click', function () {
    t = (t + 1) % 3;
    root.dataset.theme = order[t];
    b.dataset.mode = order[t];
    b.setAttribute('aria-label', 'Theme: ' + order[t] + '. Change theme');
  });

  var deck = document.getElementById('deck');
  var slides = [].slice.call(deck.querySelectorAll('.slide'));
  var live = document.getElementById('live');
  var links = document.querySelectorAll('.dots a, .sheet a'), navs = document.querySelectorAll('.nav a');
  var cur = -1, goal = 0, gliding = false, announce = false;   // goal = where goTo() is gliding to, only valid while gliding

  function setCurrent(i) {
    if (i === cur) return;
    cur = i;
    var s = slides[i], id = s.id;
    document.documentElement.style.setProperty('--turn', (i * 40) + 'deg');
    [].forEach.call(links, function (a) { a.setAttribute('aria-current', a.hash === '#' + id ? 'true' : 'false'); });
    var navId = id === 'experience' ? 'about' : id;
    [].forEach.call(navs, function (a) { a.setAttribute('aria-current', a.hash === '#' + navId ? 'true' : 'false'); });
    showBlocks(s);
    if (announce) live.textContent = 'Slide ' + (i + 1) + ' of ' + slides.length + ', ' + s.dataset.name;
  }
  function setInert() {
    slides.forEach(function (s, k) { if (k === cur) s.removeAttribute('inert'); else s.setAttribute('inert', ''); });
  }
  function indexNow() { return Math.max(0, Math.min(slides.length - 1, Math.round(deck.scrollLeft / deck.clientWidth))); }

  function goTo(i, opts) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    opts = opts || {};
    announce = true; goal = i; gliding = true;
    slides[i].removeAttribute('inert');
    deck.scrollTo({ left: i * deck.clientWidth, behavior: opts.instant || !motionOK() ? 'auto' : 'smooth' });
    if (opts.hash !== false) { try { history.replaceState(null, '', '#' + slides[i].id); } catch (err) {} }
    if (opts.focusHeading) { var h = slides[i].querySelector('[tabindex="-1"]'); if (h) h.focus({ preventScroll: true }); }
    if (opts.instant || !motionOK()) { setCurrent(i); setInert(); }
  }

  var ticking = false, settle;
  deck.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; setCurrent(indexNow()); }); }
    clearTimeout(settle);
    settle = setTimeout(function () { setCurrent(indexNow()); setInert(); gliding = false; }, 120);
  }, { passive: true });
  // The visitor takes over (finger, mouse button, sideways wheel or trackpad): from now on only the real position counts.
  deck.addEventListener('pointerdown', function () { gliding = false; });
  deck.addEventListener('wheel', function (e) { if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) gliding = false; }, { passive: true });
  window.addEventListener('resize', function () { deck.scrollLeft = (gliding ? goal : cur) * deck.clientWidth; });

  // ---------- NEW in Option 1: mouse wheel moves the deck sideways (desktop mouse only) ----------
  // Who gets it: a fine pointer that can hover, motion allowed, any window width. Checked on every
  // wheel event, so resizing or turning reduced motion on takes effect at once. Everyone else: the handler
  // returns on its first line and the browser does its normal thing.
  // Never blocked: Ctrl/Cmd+wheel (zoom), sideways trackpad swipes (deltaX wins), the slide's own down/up
  // scroll, keyboard, buttons, text selection. At slide 1 going up or slide 6 going down the event passes
  // through untouched, so nobody is held at the ends.
  // One flick = one slide: a flick is a run of wheel events with no 250ms gap. Only its first event moves,
  // and moves are at least 600ms apart. Long trackpad inertia stays one flick.
  if (window.matchMedia) {
    var wheelMq = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    var lastMove = 0, lastWheel = 0, aim = 0;
    var canScroll = function (s, dir) {
      return dir > 0 ? s.scrollTop + s.clientHeight < s.scrollHeight - 1 : s.scrollTop > 0;
    };
    deck.addEventListener('wheel', function (e) {
      if (!wheelMq.matches || e.ctrlKey || e.metaKey) return;
      if (e.deltaY === 0 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      var dir = e.deltaY > 0 ? 1 : -1;
      var s = e.target.closest && e.target.closest('.slide');
      var now = Date.now(), newFlick = now - lastWheel > 250;
      lastWheel = now;                                         // every tick counts, also ticks that scroll the slide
      if (s && canScroll(s, dir)) return;                      // the slide finishes its own scroll first
      if (now - lastMove > 1000) aim = cur;                    // glide is over: trust the deck position
      var to = aim + dir;
      if (to < 0 || to >= slides.length) return;               // at the ends: page behaves normally
      e.preventDefault();                                      // the only place the wheel is taken over
      if (!newFlick || now - lastMove < 600) return;           // rest of the same flick: swallowed, no move
      lastMove = now; aim = to;
      goTo(to);
    }, { passive: false });
  }

  var mb = document.getElementById('menuBtn'), sheet = document.getElementById('phoneMenu');
  function menuOpen() { return mb.getAttribute('aria-expanded') === 'true'; }
  function setMenu(open, returnFocus) {
    mb.setAttribute('aria-expanded', open ? 'true' : 'false');
    sheet.classList.toggle('open', open);
    if (open) { var first = sheet.querySelector('a'); if (first) first.focus(); }
    else if (returnFocus) mb.focus();
  }
  mb.addEventListener('click', function () { setMenu(!menuOpen(), false); });
  document.addEventListener('click', function (e) {
    if (menuOpen() && !sheet.contains(e.target) && !mb.contains(e.target)) setMenu(false, false);
  });
  sheet.addEventListener('focusout', function (e) {
    if (e.relatedTarget && !sheet.contains(e.relatedTarget) && e.relatedTarget !== mb) setMenu(false, false);
  });
  if (window.matchMedia) {
    var mq = matchMedia('(min-width: 1024px)');
    var onMq = function () { if (mq.matches) setMenu(false, false); };
    mq.addEventListener ? mq.addEventListener('change', onMq) : mq.addListener(onMq);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var s = byHash(a.hash), i = slides.indexOf(s);
    if (i < 0) return;
    e.preventDefault();
    var fromMenu = sheet.contains(a);
    if (fromMenu) setMenu(false, false);
    goTo(i, { focusHeading: !a.closest('.dots') });
  });
  window.addEventListener('hashchange', function () {
    var i = slides.indexOf(byHash(location.hash)); if (i >= 0) goTo(i, { hash: false });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuOpen()) { setMenu(false, true); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || menuOpen()) return;
    var el = e.target;
    if (el && el.closest && (el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-chat]'))) return;
    var map = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: slides.length - 1 };
    if (!(e.key in map)) return;
    e.preventDefault();
    if (map[e.key] !== cur) goTo(map[e.key]);
  });

  var start = slides.indexOf(byHash(location.hash));
  if (start < 0) start = 0;
  goTo(start, { instant: true, hash: false });
  announce = false;
  window.revealReady = true;
})();
