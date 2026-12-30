/* company.js: Company work as a star sky. Each star is a project: click, tap, Enter or Space opens the big view
   (#jobHover), which grows out of the star and goes back to it. On the other slides the same stars travel along the
   edge of the window with the glow, and they fly to their places when Company work comes. All texts live in index.html.
   Look: "Company work" in deck.css. Design: .team/design/site-final-approved.html and site-phone-approved.html (2026-12-30). */
(function () {
  var sky = document.getElementById('sky'), view = document.getElementById('jobHover');
  if (!sky || !view || !view.showPopover) return;              // old browser: the plain list in index.html stays

  var MOVE_TIME = 400;                                         // ms of motion, same as in deck.css
  var TELL_AFTER = 230;                                        // ms until the description comes: the picture has then grown 85%
  var DOUBLE_CLICK = 500;                                      // ms after opening in which a click still belongs to a double click
  var FOLD_TIME = 240;                                         // ms for the description to fold in before the view goes back
  var skyMq = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)');   // same as in deck.css
  var calmMq = matchMedia('(prefers-reduced-motion: reduce)');
  var slideKeys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];  // the keys deck.js uses to change slides
  var slide = sky.closest('.slide'), deck = document.getElementById('deck');
  var companyAt = [].indexOf.call(deck.querySelectorAll('.slide'), slide);
  var page = 0, home = false;                                  // which slide is showing (1.5 = halfway to slide 2), and is it this one?
  var openPage = 0, openedAt = 0;                              // the slide where the view was opened, and when
  var shot = view.querySelector('.view-shot'), title = view.querySelector('h3'), info = view.querySelector('.view-info'), closeBtn = view.querySelector('.view-close');
  var current = null;                                          // the star whose view is open (null while closing)
  var lifted = null;                                           // the star the view belongs to: open, or still on its way back
  var next = null;                                             // the star that opens when the view is back
  var tellTimer, endTimer;

  // ---------- Build the stars ----------
  // One light ray through the center: long and very thin.
  function ray(id, len, w) {
    var c = 100, q = w * .25;
    return '<path fill="url(#' + id + ')" d="M' + [c, c - len] + 'Q' + [c + q, c - w, c + w, c] + 'Q' + [c + q, c + w, c, c + len] +
      'Q' + [c - q, c + w, c - w, c] + 'Q' + [c - q, c - w, c, c - len] + 'Z"/>';
  }
  // The gradient ids carry the star's number, because every star has its own color.
  function drawing(n) {
    var halo = 'star-halo-' + n, rays = 'star-ray-' + n, core = 'star-core-' + n, flare = 'star-flare-' + n;
    return '<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs>' +
      '<radialGradient id="' + halo + '"><stop class="c1" offset="0" stop-opacity=".85"/><stop class="c1" offset=".18" stop-opacity=".38"/><stop class="c1" offset=".45" stop-opacity=".1"/><stop class="c1" offset="1" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + rays + '" gradientUnits="userSpaceOnUse" cx="100" cy="100" r="98"><stop class="c0" offset="0"/><stop class="c0" offset=".25" stop-opacity=".9"/><stop class="c1" offset=".6" stop-opacity=".4"/><stop class="c1" offset="1" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + core + '"><stop class="c0" offset="0"/><stop class="c0" offset=".45"/><stop class="c1" offset=".7" stop-opacity=".6"/><stop class="c1" offset="1" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + flare + '"><stop class="c0" offset="0"/><stop class="c0" offset=".12" stop-opacity=".9"/><stop class="c1" offset=".3" stop-opacity=".55"/><stop class="c1" offset=".6" stop-opacity=".16"/><stop class="c1" offset="1" stop-opacity="0"/></radialGradient></defs>' +
      '<circle class="flare" cx="100" cy="100" r="100" fill="url(#' + flare + ')"/><circle class="halo" cx="100" cy="100" r="78" fill="url(#' + halo + ')"/>' +
      '<g class="shine"><g class="rays">' + ray(rays, 96, 6) + '<g transform="rotate(90 100 100)">' + ray(rays, 84, 6) + '</g>' +
      '<g opacity=".4" transform="rotate(45 100 100)">' + ray(rays, 38, 5) + '</g><g opacity=".4" transform="rotate(-45 100 100)">' + ray(rays, 38, 5) + '</g></g>' +
      '<circle cx="100" cy="100" r="17" fill="url(#' + core + ')"/></g></svg><span></span>';
  }
  // x, y = where the star is in the window, vx, vy = its speed, hx, hy = its home on Company work.
  // landed = locked in at home, riding = arrived at the edge, wait = seconds since Company work came, half = half the width of its name.
  var stars = [].map.call(sky.children, function (li, n) {
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'star';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = drawing(n);
    btn.lastChild.textContent = li.querySelector('h3').textContent;
    li.prepend(btn);
    return { li: li, btn: btn, x: 0, y: 0, vx: 0, vy: 0, hx: 0, hy: 0, landed: false, riding: false, wait: 0, half: 0, side: '', glow: '', grip: null };
  });
  slide.classList.add('sky-ready');                            // the CSS now hides the plain texts and shows the stars

  // ---------- The big view ----------
  // Copy the project's picture and text into the view, so the text is written only once, in the list.
  function copyAll(from, to) { [].forEach.call(from.children, function (el) { to.appendChild(el.cloneNode(true)); }); }
  function fill(star) {
    var li = star.parentNode;
    shot.replaceChildren(); info.replaceChildren();
    copyAll(li.querySelector('.job-shot'), shot);
    [].forEach.call(shot.querySelectorAll('img'), function (img) { img.decoding = 'sync'; });   // no empty first frame
    title.textContent = li.querySelector('h3').textContent;
    copyAll(li.querySelector('.job-info'), info);
  }
  // Tell the CSS where the star is now. The view starts and ends there.
  function aimAt(star) {
    var r = star.querySelector('svg').getBoundingClientRect();
    view.style.setProperty('--star-left', r.left + 'px');
    view.style.setProperty('--star-top', r.top + 'px');
    view.style.setProperty('--star-size', r.width + 'px');
  }
  function infoScrolls() { return info.scrollHeight > info.clientHeight + 1; }
  // Tell the CSS how tall the text is (its own 58px already count one title line). Long text can be scrolled with the keyboard too.
  function measureInfo() {
    view.style.setProperty('--info-h', info.scrollHeight + Math.max(0, title.offsetHeight - 56) + 'px');
    if (infoScrolls()) info.tabIndex = 0; else info.removeAttribute('tabindex');
  }

  function moving() { return Math.abs(page - Math.round(page)) * deck.clientWidth > 2; }   // the deck is between two slides
  function open(star) {
    if (star === current || moving()) return;
    if (lifted && lifted !== star) { next = star; return; }    // still going back to another star: finish() opens this one
    clearTimeout(tellTimer); clearTimeout(endTimer);
    next = null;
    current = star; openPage = Math.round(page); openedAt = performance.now();
    if (!lifted) {                                             // else it was on its way back: just turn around
      fill(star);
      aimAt(star);
      lifted = star;
      view.showPopover();
      info.scrollTop = 0;
      measureInfo();                                           // this also lets the browser note the start size
    }
    star.classList.add('open');
    view.classList.remove('closing');
    view.classList.add('shown');                               // the picture grows ...
    closeBtn.focus({ preventScroll: true });
    if (calmMq.matches) tell(); else tellTimer = setTimeout(tell, TELL_AFTER);
  }
  function tell() { view.classList.add('told'); }              // ... and near the end the description pops out of its side
  // Smooth close: fold the description in, travel back to the star, then really close.
  function close() {
    if (!current) return;
    clearTimeout(tellTimer);
    if (calmMq.matches) { finish(); return; }
    aimAt(current);                                            // measured again: the window may have been resized
    current = null;
    var fold = view.classList.contains('told') ? FOLD_TIME : 0;
    view.classList.add('closing');
    view.classList.remove('told');
    endTimer = setTimeout(goHome, fold);
  }
  function goHome() {
    view.classList.remove('shown');
    lifted.classList.remove('open');
    endTimer = setTimeout(finish, MOVE_TIME + 50);
  }
  // The end of every close: the view goes away and the keyboard is back on the star.
  function finish() {
    clearTimeout(tellTimer); clearTimeout(endTimer);
    var star = lifted, at = document.activeElement, waiting = next;
    current = lifted = next = null;
    if (!star) return;
    star.classList.remove('open');
    if (view.contains(at) || at === document.body) {           // not when the visitor already went elsewhere
      layer.removeAttribute('aria-hidden');                    // before the focus: see hideFromReaders()
      star.focus({ preventScroll: true });
    }
    view.classList.remove('shown', 'told', 'closing');
    if (view.matches(':popover-open')) view.hidePopover();
    if (waiting) open(waiting);
  }
  // Close at once and forget a waiting star. Safe to call at any moment.
  function closeNow() { next = null; finish(); }

  stars.forEach(function (s) { s.btn.addEventListener('click', function () { open(s.btn); }); });
  closeBtn.addEventListener('click', close);
  // A click outside only closes the view: it does not also press what lies behind it.
  // Without the first line, what lies behind would take the focus, and it could not go back to the star.
  // A drag that began in the view (selecting text) and ends outside is not a click outside.
  var fromView = false;
  document.addEventListener('mousedown', function (e) { fromView = view.contains(e.target); if (current && !fromView) e.preventDefault(); }, true);
  document.addEventListener('click', function (e) {
    if (!current) return;
    // The second click of a double click must not close the view: not as a click outside, and not on the close button, which
    // is still unseen and lies on the star. detail is 0 for Enter and Space, so the keyboard can close at once.
    if (e.detail && performance.now() - openedAt < DOUBLE_CLICK) { e.preventDefault(); e.stopPropagation(); return; }
    if (fromView || view.contains(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    close();
  }, true);
  document.addEventListener('keydown', function (e) {
    // Enter held down must not open and close the view again and again.
    if (e.repeat && e.key === 'Enter' && (view.contains(e.target) || sky.contains(e.target) || layer.contains(e.target))) { e.preventDefault(); return; }
    if (!lifted) return;
    if (e.key === 'Tab') {                                     // Tab stays inside: the close button, and the text when it scrolls
      var stops = info.tabIndex === 0 ? [closeBtn, info] : [closeBtn];
      e.preventDefault();
      stops[(stops.indexOf(document.activeElement) + 1) % stops.length].focus();
    } else if (e.key === 'Escape') { next = null; close(); }
    else if (slideKeys.indexOf(e.key) >= 0) closeNow();        // deck.js then changes the slide
  }, true);
  // Wheel: scroll long details, otherwise close, so a visitor is never stuck on this slide.
  document.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey) return;                        // that is zoom
    next = null;
    if (current && !(info.contains(e.target) && infoScrolls())) close();
  }, { capture: true, passive: true });
  // Resized while open: the details may need another height. While closing: the star is no longer where the view is going.
  window.addEventListener('resize', function () { if (current) measureInfo(); else closeNow(); });

  // ---------- The living sky ----------
  // The five stars live in one layer over all slides. On Company work each star has its own place (its home): it leans
  // toward a near mouse, can be grabbed and thrown, and a click on empty sky sends a shooting star. A finger does the same,
  // but it has to rest on a star for a moment first, because a finger that moves swipes the page. On the other slides
  // the stars travel along the edge of the window with the glow. Tiny stars (canvas) lie behind the content everywhere.
  // Stars never take a press themselves (pointer-events: none). The deck asks starAt() which star was meant, and only
  // when no link or button lies there. So nothing is ever blocked, and wheel and finger swipes work on top of a star too.
  // The loop sleeps when nothing moves on Company work, and in a hidden tab.
  // With "reduce motion" nothing moves: the stars stay in their list inside the slide and the CSS puts them in place.
  var REACH = 170, LEAN = .16, PUSH_REACH = 120, DUST = 110, AWAY = -9999;
  var REST = 100, HOLD = 220, SLIP = 10;                       // a finger: ms until the tiny stars make room, ms until it picks a star up, px that make it a swipe
  var SPREAD = [0, -24, 22, -46, 42];                          // degrees each star flies before or after the first one
  var SPIN_TIME = 24000;                                       // ms for one round, same as edge-spin in deck.css
  var layer = document.createElement('ul'), canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  var travel = false, running = false, frame = 0, last = 0;
  var W = 0, H = 0, wide = false, ink = '', skyTop = 0;        // skyTop = how far the slide is scrolled down
  var turn = 0, spin = null;                                   // the glow: its extra turn per slide, and its CSS animation
  var dust = [], meteors = [], mouse = { x: AWAY, y: AWAY, free: false, finger: false };   // free = no link or button under it, finger = it is a finger or a pen
  var near = null, held = null, pressed, dragged = false;      // the star under the mouse, in the hand, and where the last press began
  var seed = 7;                                                // a fixed seed: the same tiny stars on every visit
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  for (var d = 0; d < DUST; d++) dust.push({ hx: rnd(), hy: rnd(), r: .5 + rnd() * .7, a: .14 + rnd() * .36, deep: .04 + rnd() * .2, x: 0, y: 0, vx: 0, vy: 0 });
  canvas.className = 'dust'; canvas.setAttribute('aria-hidden', 'true');
  layer.className = 'heaven';
  slide.after(layer);                                          // here Tab reaches the stars when Company work is showing

  function measure() {
    letGo();                                                   // the phone was turned: the finger is no longer on the star
    var box = travel ? deck : slide, sharp = Math.min(devicePixelRatio || 1, 2);
    W = box.clientWidth; H = box.clientHeight; wide = skyMq.matches;
    canvas.width = W * sharp; canvas.height = H * sharp; pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    stars.forEach(function (s) {
      var look = getComputedStyle(s.li), room;
      s.half = s.btn.lastChild.offsetWidth / 2; room = s.half + 8;
      s.hx = sky.offsetLeft + sky.offsetWidth * parseFloat(look.getPropertyValue('--at-x')) / 100;
      s.hx = Math.round(Math.max(room, Math.min(W - room, s.hx)));   // never a name that is cut off; whole pixels keep it sharp
      s.hy = Math.round(sky.offsetTop + sky.offsetHeight * parseFloat(look.getPropertyValue('--at-y')) / 100);
    });
    recolor(); wake();
  }
  function recolor() {
    ink = getComputedStyle(canvas).color;
    stars.forEach(function (s) { s.glow = getComputedStyle(s.btn.querySelector('.c1')).stopColor; });
    draw();
  }

  // ---- Drawing ----
  function line(x, y, x2, y2, color, alpha, width) {           // a tail of light that fades out
    var tail = pen.createLinearGradient(x, y, x2, y2);
    tail.addColorStop(0, color); tail.addColorStop(1, 'transparent');
    pen.globalAlpha = alpha; pen.strokeStyle = tail; pen.lineWidth = width; pen.lineCap = 'round';
    pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x2, y2); pen.stroke();
  }
  // Tiny stars shift a little when the slide changes: far ones less than near ones.
  function dustX(p) { var x = (p.hx - (travel ? page : companyAt) * p.deep) % 1; return (x < 0 ? x + 1 : x) * W; }
  function draw() {
    pen.clearRect(0, 0, W, H); pen.fillStyle = ink;
    dust.forEach(function (p) {
      var x = dustX(p) + p.x, y = p.hy * H + p.y, shine = Math.max(0, 1 - Math.hypot(mouse.x - x, mouse.y - y) / 200);
      pen.globalAlpha = Math.min(1, p.a + shine * .6); pen.beginPath(); pen.arc(x, y, p.r + shine * .7, 0, 7); pen.fill();
    });
    stars.forEach(function (s) {                               // the faster a star flies, the longer its tail
      var v = Math.hypot(s.vx, s.vy);
      if (v >= 60 && lifted !== s.btn) line(s.x, s.y, s.x - s.vx * .16, s.y - s.vy * .16, s.glow, Math.min(.7, v / 900 + .1), 1.8);
    });
    meteors.forEach(function (m) { line(m.x, m.y, m.x - m.vx * .16, m.y - m.vy * .16, ink, Math.sin(Math.PI * Math.min(1, m.t / m.life)), 1.6); });
    pen.globalAlpha = 1;
  }

  // ---- Moving ----
  // A spring: pull toward (tx, ty), slow down a little every step. Returns how much motion is left.
  function spring(p, tx, ty, pull, drag, dt) {
    p.vx += ((tx - p.x) * pull - p.vx * drag) * dt; p.vy += ((ty - p.y) * pull - p.vy * drag) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    return Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(tx - p.x) + Math.abs(ty - p.y);
  }
  // Where star n belongs on the edge now: a path along the window with round corners (a small window: closer to the edge).
  function edgePlace(n) {
    var a = (270 + turn + (spin ? spin.currentTime / SPIN_TIME * 360 : 0) + SPREAD[n]) * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a);
    var inset = wide ? 30 + n % 2 * 14 : 11, bend = wide ? 6 : 14, w = W / 2 - inset, h = H / 2 - inset;
    var t = Math.pow(Math.pow(Math.abs(x / w), bend) + Math.pow(Math.abs(y / h), bend), -1 / bend);
    return { x: W / 2 + x * t, y: H / 2 + y * t };
  }
  function setLanded(s, on) { s.landed = on; s.btn.classList.toggle('flying', !on); }
  function lockIn(s) {                                         // arrived: a short flash, then the star is full size
    setLanded(s, true);
    s.btn.classList.add('locked');
    setTimeout(function () { s.btn.classList.remove('locked'); }, 260);
  }
  function place(s) {
    s.li.style.transform = 'translate(' + s.x.toFixed(2) + 'px,' + s.y.toFixed(2) + 'px) translate(-50%,-50%)';
    // The name of a traveling star stands on the side with room.
    var side = s.landed ? '' : s.x < 130 ? 'right' : s.x > W - 130 ? 'left' : s.y > H / 2 ? 'up' : '';
    if (side !== s.side) s.li.dataset.side = s.side = side;
  }
  // One step for one star. Returns how much motion is left.
  function fly(s, n, dt) {
    if (s === held) return 99;
    if (lifted === s.btn && !s.landed) { s.vx = s.vy = 0; return 99; }   // it waits where it was opened
    if (home) s.wait += dt;
    if (s.landed || home && s.wait > .1 + n * .13) {           // one after another, like parts locking into place
      var y = s.hy - skyTop, gx = mouse.x - s.hx, gy = mouse.y - y, on = !lifted && Math.hypot(gx, gy) < REACH;   // while the view is out, its star waits at home
      if (s.landed) return spring(s, s.hx + (on ? gx * LEAN : 0), y + (on ? gy * LEAN : 0), 120, 11, dt);
      spring(s, s.hx, y, 60, 11, dt);
      if (Math.hypot(s.hx - s.x, y - s.y) < 14) lockIn(s);
    } else if (s === near) {                                   // point at a star and it waits for you
      var slow = Math.pow(.85, dt * 60);
      s.vx *= slow; s.vy *= slow; s.x += s.vx * dt; s.y += s.vy * dt;
    } else {
      var to = edgePlace(n);
      spring(s, to.x, to.y, 26, 7.5, dt);
      if (Math.min(s.x, s.y, W - s.x, H - s.y) < 70) s.riding = true;   // it stays true: the round corners are further from the edge
    }
    return 99;
  }
  function step(now) {
    var dt = Math.max(0, Math.min(.032, (now - last) / 1000)), energy = 0; last = now;
    turn += (Math.round(page) * 40 - turn) * Math.min(1, dt * 3);
    setNear(mouse.free && !lifted && !held ? starAt(mouse.x, mouse.y) : null);
    stars.forEach(function (s, n) { energy = Math.max(energy, fly(s, n, dt)); place(s); });
    var reach = mouse.finger ? 150 : PUSH_REACH, far = mouse.finger ? 60 : 34;   // a finger hides more than a mouse
    dust.forEach(function (p) {
      var gx = dustX(p) - mouse.x, gy = p.hy * H - mouse.y, gap = Math.hypot(gx, gy) || 1, push = gap < reach ? (1 - gap / reach) * far : 0;
      energy = Math.max(energy, spring(p, gx / gap * push, gy / gap * push, 60, 12, dt));
    });
    meteors = meteors.filter(function (m) { m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; return m.t < m.life; });
    draw();
    if (!home || energy > .3 || meteors.length) frame = requestAnimationFrame(step); else running = false;
  }
  function wake() {
    if (running || !travel || document.hidden) return;
    running = true; last = performance.now(); frame = requestAnimationFrame(step);
  }
  function sleep() { letGo(); cancelAnimationFrame(frame); running = false; }
  // Put every star where it belongs at once: at the start, and when the visitor comes back to the tab.
  function settle() {
    letGo(); drop();
    turn = Math.round(page) * 40; meteors = []; mouse.x = mouse.y = AWAY; setNear(null);
    stars.forEach(function (s, n) {
      var to = home ? { x: s.hx, y: s.hy - skyTop } : edgePlace(n);
      s.x = to.x; s.y = to.y; s.vx = s.vy = s.wait = 0; s.riding = !home;
      setLanded(s, home); place(s);
    });
    dust.forEach(function (p) { p.x = p.y = p.vx = p.vy = 0; });
    draw(); wake();
  }
  // Tab reaches the stars only on Company work, so other slides do not start with five extra stops.
  function setTabStops() {
    stars.forEach(function (s) { s.btn.tabIndex = !travel || home ? 0 : -1; });
    hideFromReaders();
  }
  // Screen readers find the stars only on Company work too, or while the focus is on one (a view was closed there).
  function hideFromReaders() {
    if (travel && !home && !layer.contains(document.activeElement)) layer.setAttribute('aria-hidden', 'true');
    else layer.removeAttribute('aria-hidden');
  }
  layer.addEventListener('focusout', hideFromReaders);
  // Which slide is showing? Runs on every scroll of the deck.
  function track() {
    var was = home;
    page = deck.scrollLeft / deck.clientWidth; home = Math.round(page) === companyAt;
    if (lifted && Math.abs(page - openPage) * deck.clientWidth > 2) closeNow();   // the slide moves away under an open view
    if (!travel) return;
    letGo();
    // The slide changes: a star does not keep the focus while it flies along the edge.
    if (!home && layer.contains(document.activeElement) && moving()) document.activeElement.blur();
    if (home !== was) {
      stars.forEach(function (s) {
        s.wait = 0; s.riding = false;
        if (!home) setLanded(s, false);
      });
      setTabStops();
    }
    wake();
  }
  // Living sky, or a still one with "reduce motion": the same stars, in the layer or in the slide.
  function setMode() {
    var at = document.activeElement;
    closeNow(); drop(); sleep();
    travel = !calmMq.matches;
    (travel ? document.body : slide).prepend(canvas);
    stars.forEach(function (s) {
      (travel ? layer : sky).appendChild(s.li);
      if (!travel) { s.li.style.transform = ''; setLanded(s, true); }
    });
    if (sky.contains(at) || layer.contains(at)) at.focus({ preventScroll: true });   // moving an element drops its focus
    spin = document.getAnimations().filter(function (a) { return a.animationName === 'edge-spin'; })[0];
    setTabStops(); measure();
    if (travel) settle();
  }

  // ---- Mouse and touch ----
  // The nearest star at this point. At home its name counts too. Traveling stars can only be picked in a wide window with a mouse.
  function starAt(x, y) {
    var best = null, bestGap = Infinity;
    stars.forEach(function (s) {
      var dx = Math.abs(x - s.x), dy = y - s.y, gap = Math.hypot(dx, dy), box = wide ? 28 : 32;
      var hit = Math.max(dx, Math.abs(dy)) <= box || s.landed && dx <= s.half && dy > 0 && dy <= 44;
      if (hit && gap < bestGap && (s.landed || wide && s.riding)) { best = s; bestGap = gap; }
    });
    return best;
  }
  function setNear(s) {
    if (s === near) return;
    if (near) near.btn.classList.remove('near');
    if (s) s.btn.classList.add('near');
    near = s; deck.classList.toggle('on-star', !!s);
  }
  function onControl(e) { return !!e.target.closest('a, button'); }
  function heldBy(e) { return !!held && held.grip.id === e.pointerId; }
  function grab(e) {
    held = pressed;
    held.grip = { x: e.clientX - held.x, y: e.clientY - held.y, sx: e.clientX, sy: e.clientY, t: e.timeStamp, id: e.pointerId, finger: e.pointerType !== 'mouse' };
    wake();
  }
  function drop() {
    if (!held) return;
    var s = held, v = Math.hypot(s.vx, s.vy);
    held = null; s.btn.classList.remove('held'); deck.classList.remove('holding');
    if (v > 1500) { s.vx *= 1500 / v; s.vy *= 1500 / v; }      // a hard throw stays on the page
    setLanded(s, home); wake();
  }
  document.addEventListener('pointermove', function (e) {
    if (!travel) return;
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.finger = false; mouse.free = deck.contains(e.target) && !onControl(e); }
    else if (heldBy(e)) pushFrom(e);
    else { fingerSlips(e); return; }
    if (heldBy(e)) {
      var g = held.grip, x = e.clientX - g.x, y = e.clientY - g.y, t = Math.max(8, e.timeStamp - g.t);
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > (g.finger ? SLIP : 6) && !dragged) { dragged = true; held.btn.classList.add('held'); deck.classList.add('holding'); }
      if (dragged) { held.vx = (x - held.x) / t * 1000; held.vy = (y - held.y) / t * 1000; held.x = x; held.y = y; }
      g.t = e.timeStamp;
    }
    wake();
  });
  document.documentElement.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'mouse') return; mouse.x = mouse.y = AWAY; wake(); });
  deck.addEventListener('pointerdown', function (e) {
    stopWaiting(); drop();                                     // a second finger lets the star go ...
    dragged = false;
    if (!e.isPrimary) { pressed = null; return; }              // ... and opens nothing
    pressed = travel && !e.button && !onControl(e) ? starAt(e.clientX, e.clientY) : null;
    if (travel && !e.button && e.pointerType !== 'mouse') fingerRests(e);
    if (!pressed || lifted || e.pointerType !== 'mouse') return;
    grab(e); deck.setPointerCapture(e.pointerId);
  });
  deck.addEventListener('pointerup', function (e) {
    var slowTap = heldBy(e) && held.grip.finger && !dragged ? held : null;   // picked up, but not moved
    if (e.pointerType !== 'mouse') fingerLifts(e);
    if (heldBy(e)) drop();
    if (slowTap) { pressed = null; slowTap.btn.click(); }
  });
  deck.addEventListener('pointercancel', function (e) {        // the browser took the finger for a swipe
    if (e.pointerType !== 'mouse') { stopWaiting(); pushNoMore(); }
  });
  ['pointercancel', 'lostpointercapture'].forEach(function (type) { deck.addEventListener(type, function (e) { if (heldBy(e)) drop(); }); });

  // A finger that moves swipes the page, so nothing happens until it has rested: first the tiny stars make room, then it
  // picks the star up. Never wake the loop when a finger lands: that makes short swipes fail.
  var touch = null, restTimer = 0, holdTimer = 0, leaveTimer = 0;   // touch = the waiting finger: where it landed, and its last event
  function fingerRests(e) {
    touch = { x: e.clientX, y: e.clientY, last: e };
    restTimer = setTimeout(function () { restTimer = 0; pushFrom(touch.last); wake(); }, REST);
    if (pressed && pressed.landed) holdTimer = setTimeout(pickUp, HOLD);
  }
  function fingerSlips(e) {
    if (!touch) return;
    touch.last = e;
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > SLIP) stopWaiting();
  }
  function fingerLifts(e) {
    if (restTimer && !lifted) { pushFrom(e); wake(); leaveTimer = setTimeout(pushNoMore, 160); }   // a quick tap: a short push
    else pushNoMore();
    stopWaiting();
  }
  function stopWaiting() { clearTimeout(restTimer); clearTimeout(holdTimer); restTimer = 0; touch = null; }
  function pickUp() {
    var e = touch.last;
    if (lifted || !home || moving() || !pressed.landed || starAt(e.clientX, e.clientY) !== pressed) return;   // the star may have moved away
    grab(e); held.btn.classList.add('held');
  }
  // The slide moves, the phone turns or the tab is left: a finger no longer has its star. A mouse keeps it.
  function letGo() {
    if (touch || held && held.grip.finger) pressed = null;     // also when it was still waiting: lifting it must not open a project
    stopWaiting();
    if (held && held.grip.finger) drop();
  }
  function pushFrom(e) { clearTimeout(leaveTimer); mouse.x = e.clientX; mouse.y = e.clientY; mouse.finger = true; mouse.free = false; }
  function pushNoMore() { if (mouse.finger) { mouse.x = mouse.y = AWAY; mouse.finger = false; wake(); } }
  // While a finger carries a star, it must not also scroll the page or open the browser's menu.
  slide.addEventListener('touchmove', function (e) { if (held && held.grip.finger && e.cancelable) e.preventDefault(); }, { passive: false });
  slide.addEventListener('contextmenu', function (e) { if (held && held.grip.finger) e.preventDefault(); });

  deck.addEventListener('mousedown', function (e) { if (pressed) e.preventDefault(); });   // a press on a star does not select text
  deck.addEventListener('click', function (e) {
    if (!travel || onControl(e)) return;
    var s = pressed === undefined ? starAt(e.clientX, e.clientY) : pressed;   // undefined: a click without a press (some screen readers)
    pressed = undefined;
    if (s) { if (!dragged) s.btn.click(); return; }            // a drag is not a click
    if (!home || lifted || meteors.length > 4) return;
    var tilt = (18 + Math.random() * 20) * Math.PI / 180, speed = 900 + Math.random() * 300;
    meteors.push({ x: e.clientX, y: e.clientY, vx: Math.cos(tilt) * speed * (e.clientX > W / 2 ? -1 : 1), vy: Math.sin(tilt) * speed, t: 0, life: .75 });
    wake();
  });

  // ---- When something around the sky changes ----
  deck.addEventListener('scroll', track, { passive: true });
  slide.addEventListener('scroll', function () {               // a small window: the stars scroll with the slide
    var by = slide.scrollTop - skyTop; skyTop += by;
    if (!travel) return;
    letGo();
    stars.forEach(function (s) { if (s.landed && s !== held) { s.y -= by; place(s); } });
    wake();
  }, { passive: true });
  stars.forEach(function (s) {                                 // Tab to a star that is scrolled out of a small window
    s.btn.addEventListener('focus', function () { if (travel && s.landed && (s.y < 40 || s.y > H - 60)) slide.scrollTop += s.y - H / 2; });
  });
  // The window can move to a sharper or less sharp screen without changing its size.
  function watchSharpness() {
    matchMedia('(resolution: ' + devicePixelRatio + 'dppx)').addEventListener('change', function () { measure(); watchSharpness(); }, { once: true });
  }
  watchSharpness();
  track(); setMode();
  var sizes = new ResizeObserver(measure);                     // also runs once at the start
  sizes.observe(slide); sizes.observe(sky);
  skyMq.addEventListener('change', measure);
  calmMq.addEventListener('change', setMode);
  document.fonts.ready.then(measure);
  document.addEventListener('visibilitychange', function () { if (document.hidden) sleep(); else if (travel) settle(); });
  // Theme button, and "system" when the computer changes its theme.
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
})();
