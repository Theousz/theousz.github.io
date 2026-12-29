/*!
 * pixel-kit.js — minimalist pages with pixel accents and game-like interactions.
 * Vanilla JS, no build step, no dependencies. Load pixel-icons.js first.
 *
 * Load order: pixel-icons.js, then pixel-kit.js, then
 *   PixelKit.init({ cursor: true, sound: true, particles: true });
 * Call init() after the page HTML is parsed (scripts at the end of the body).
 * Safe to inline inside a <script> tag: this file never contains a closing script tag.
 *
 * Sections
 *   1. Helpers
 *   2. Icons & sprites      data-px-icon
 *   3. Cursor               pixel arrow, accent fill on interactive elements
 *   4. Sound                8-bit sound effects with Web Audio (off by default)
 *   5. Particles            data-px-burst
 *   6. Pixelated images     data-px-pixelate, data-px-reveal
 *   7. Typewriter           data-px-type
 *   8. Easter eggs & achievements
 *   9. init()
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
   * 1. Helpers
   * ------------------------------------------------------------------ */
  const root = document.documentElement;
  const prefersReducedMotion = () => global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasFinePointer = () => global.matchMedia('(pointer: fine)').matches;

  // localStorage can throw (private mode, sandboxed iframes). Never let it break the page.
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        /* storage unavailable: the feature still works, it just isn't remembered */
      }
    },
  };

  // Read a CSS custom property from :root, e.g. cssVar('--accent', '#ff4d2e').
  const cssVar = (name, fallback) => getComputedStyle(root).getPropertyValue(name).trim() || fallback;

  const escapeAttr = (value) =>
    String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // True when the user is typing in a field (keyboard easter eggs ignore these).
  const isTypingTarget = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

  /* ------------------------------------------------------------------
   * 2. Icons & sprites
   * A grid is a multi-line string: '#' = ink, 'o' = fill, '.' = empty.
   * ------------------------------------------------------------------ */
  function parseGrid(grid) {
    return grid.trim().split('\n').map((row) => row.trim());
  }

  // Turns every cell that matches `char` into one SVG path. Horizontal runs are merged,
  // so a 16×16 icon becomes one short path instead of hundreds of <rect> elements.
  function gridToPath(rows, char) {
    let d = '';
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        if (row[x] !== char) {
          x++;
          continue;
        }
        const start = x;
        while (row[x] === char) x++;
        d += `M${start} ${y}h${x - start}v1h${start - x}z`;
      }
    });
    return d;
  }

  // Returns an <svg> string. `size` is the rendered width in CSS px: use 16, 32, 48 or 64
  // so every grid cell lands on whole screen pixels.
  function icon(name, { size = 32, label = '' } = {}) {
    const grid = (global.PIXEL_ICONS || {})[name];
    if (!grid) {
      console.warn(`[PixelKit] Unknown icon "${name}"`);
      return '';
    }
    const rows = parseGrid(grid);
    const w = rows[0].length;
    const h = rows.length;
    const a11y = label ? `role="img" aria-label="${escapeAttr(label)}"` : 'aria-hidden="true" focusable="false"';
    const fillPath = gridToPath(rows, 'o');
    return (
      `<svg class="px-icon" viewBox="0 0 ${w} ${h}" width="${size}" height="${(size * h) / w}" ` +
      `shape-rendering="crispEdges" ${a11y}>` +
      (fillPath ? `<path style="fill: var(--px-icon-fill, var(--bg))" d="${fillPath}"/>` : '') +
      `<path fill="currentColor" d="${gridToPath(rows, '#')}"/>` +
      `</svg>`
    );
  }

  // Fills every <i data-px-icon="mail" data-size="32" data-label="Email"></i> inside `scope`.
  // data-label is only for icons that carry meaning on their own; decorative icons stay hidden.
  function renderIcons(scope = document) {
    scope.querySelectorAll('[data-px-icon]').forEach((el) => {
      el.innerHTML = icon(el.dataset.pxIcon, {
        size: Number(el.dataset.size) || 32,
        label: el.dataset.label || '',
      });
    });
  }

  // Draws a grid onto a canvas and returns a PNG data URL.
  // `colors` maps grid characters to CSS colours, e.g. { '#': '#111', o: '#fff' }.
  function spriteURL(grid, colors, scale = 2) {
    const rows = parseGrid(grid);
    const canvas = document.createElement('canvas');
    canvas.width = rows[0].length * scale;
    canvas.height = rows.length * scale;
    const ctx = canvas.getContext('2d');
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (!colors[ch]) return;
        ctx.fillStyle = colors[ch];
        ctx.fillRect(x * scale, y * scale, scale, scale);
      });
    });
    return canvas.toDataURL('image/png');
  }

  /* ------------------------------------------------------------------
   * 3. Cursor
   * 12×16 arrow. At scale 2 it is 24×32 px; some systems ignore cursors larger than 32 px.
   * ------------------------------------------------------------------ */
  const CURSOR_ARROW = `
    #...........
    ##..........
    #o#.........
    #oo#........
    #ooo#.......
    #oooo#......
    #ooooo#.....
    #oooooo#....
    #ooooooo#...
    #oooooooo#..
    #ooooo#####.
    #oo#oo#.....
    #o#.#oo#....
    ##..#oo#....
    #....#oo#...
    ......##....
  `;

  const cursor = {
    enabled: false,
    options: {},

    install(options = {}) {
      if (!hasFinePointer()) return; // touch screens keep their native behaviour
      this.options = options;
      this.enabled = true;
      this.refresh();
      root.classList.add('px-has-cursor');
      // Colours come from CSS tokens, so redraw when the system colour scheme changes.
      global.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.refresh());
    },

    // Call this after changing theme tokens yourself (for example from a dark-mode toggle).
    refresh() {
      if (!this.enabled) return;
      const { scale = 2, grid = CURSOR_ARROW } = this.options;
      const outline = cssVar('--ink', '#161616');
      const normal = spriteURL(grid, { '#': outline, o: cssVar('--surface', '#ffffff') }, scale);
      const hover = spriteURL(grid, { '#': outline, o: cssVar('--accent', '#ff4d2e') }, scale);
      root.style.setProperty('--px-cursor', `url("${normal}") 0 0, auto`);
      root.style.setProperty('--px-cursor-hover', `url("${hover}") 0 0, pointer`);
    },
  };

  /* ------------------------------------------------------------------
   * 4. Sound
   * Every effect is a list of notes: [frequency Hz, start s, duration s, wave?, slideTo Hz?]
   * No audio files: everything is synthesised, so there is nothing to download.
   * ------------------------------------------------------------------ */
  const SFX = {
    blip: [[1200, 0, 0.03]],
    select: [[660, 0, 0.05], [990, 0.05, 0.08]],
    back: [[990, 0, 0.05], [660, 0.05, 0.08]],
    coin: [[988, 0, 0.08], [1319, 0.08, 0.3]],
    powerup: [[523, 0, 0.07], [659, 0.07, 0.07], [784, 0.14, 0.07], [1047, 0.21, 0.22]],
    jump: [[260, 0, 0.18, 'square', 780]],
    error: [[196, 0, 0.1], [147, 0.1, 0.22]],
    type: [[1500, 0, 0.012, 'triangle']],
  };

  const sound = {
    enabled: store.get('px-sound', false), // OFF until the visitor turns it on
    volume: 0.05,
    ctx: null,
    master: null,
    lastHover: 0,

    // Browsers only allow audio after a user gesture, so the AudioContext is created lazily.
    unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    },

    play(name) {
      if (!this.enabled || !this.ctx) return;
      const notes = SFX[name];
      if (!notes) {
        console.warn(`[PixelKit] Unknown sound "${name}"`);
        return;
      }
      const now = this.ctx.currentTime + 0.005;
      notes.forEach(([freq, start, dur, wave = 'square', slideTo]) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const t0 = now + start;
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, t0);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
        env.gain.setValueAtTime(1, t0);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur); // short "chip" decay
        osc.connect(env).connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      });
    },

    // Add or replace an effect: PixelKit.sound.define('door', [[440, 0, 0.1], [220, 0.1, 0.2]])
    define(name, notes) {
      SFX[name] = notes;
    },

    toggle(force) {
      this.enabled = typeof force === 'boolean' ? force : !this.enabled;
      store.set('px-sound', this.enabled);
      if (this.enabled) {
        this.unlock();
        this.play('select');
      }
      document.querySelectorAll('[data-px-sound-toggle]').forEach(updateSoundToggle);
      document.dispatchEvent(new CustomEvent('px:sound', { detail: { enabled: this.enabled } }));
      return this.enabled;
    },

    // Hover blips and click sounds for interactive elements, using event delegation.
    //   data-px-sfx="coin"        sound on click (default "select")
    //   data-px-hover-sfx="blip"  sound on hover (default "blip")
    //   data-px-sfx="none"        silence this element
    bind() {
      const interactive = 'a[href], button, [role="button"], summary, [data-px-sfx]';

      // If sound was left on during an earlier visit, unlock it on the first gesture.
      const firstGesture = () => {
        if (this.enabled) this.unlock();
      };
      document.addEventListener('pointerdown', firstGesture, { once: true });
      document.addEventListener('keydown', firstGesture, { once: true });

      document.addEventListener('pointerover', (e) => {
        const el = e.target.closest(interactive);
        if (!el || el.contains(e.relatedTarget) || el.dataset.pxSfx === 'none') return;
        const t = performance.now();
        if (t - this.lastHover < 60) return; // throttle so fast mouse moves don't buzz
        this.lastHover = t;
        this.play(el.dataset.pxHoverSfx || 'blip');
      });

      document.addEventListener('click', (e) => {
        const el = e.target.closest(interactive);
        if (!el || el.matches('[data-px-sound-toggle]') || el.dataset.pxSfx === 'none') return;
        this.play(el.dataset.pxSfx || 'select');
      });

      document.querySelectorAll('[data-px-sound-toggle]').forEach((btn) => {
        updateSoundToggle(btn);
        btn.addEventListener('click', () => this.toggle());
      });
    },
  };

  // Keeps a sound toggle button's state and icon in sync.
  // Markup: <button data-px-sound-toggle aria-label="Sound"><i data-px-icon="sound-off"></i></button>
  function updateSoundToggle(btn) {
    btn.setAttribute('aria-pressed', String(sound.enabled));
    const iconEl = btn.querySelector('[data-px-icon]');
    if (iconEl) {
      iconEl.dataset.pxIcon = sound.enabled ? 'sound-on' : 'sound-off';
      renderIcons(btn);
    }
  }

  /* ------------------------------------------------------------------
   * 5. Particles
   * A single full-screen canvas. The animation loop only runs while particles exist.
   * ------------------------------------------------------------------ */
  const particles = {
    list: [],
    canvas: null,
    ctx: null,
    running: false,

    setup() {
      if (this.canvas) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'px-particles';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      const resize = () => {
        canvas.width = global.innerWidth;
        canvas.height = global.innerHeight;
      };
      resize();
      global.addEventListener('resize', resize);
    },

    // Spray square "pixels" from (x, y) in viewport coordinates (event.clientX / clientY).
    burst(x, y, { count = 14, size = 4, speed = 4, colors } = {}) {
      if (prefersReducedMotion()) return;
      this.setup();
      const palette = colors || [cssVar('--accent', '#ff4d2e'), cssVar('--ink', '#161616')];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = speed * (0.5 + Math.random());
        this.list.push({
          x,
          y,
          size,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity - 2, // small upward kick
          life: 30 + Math.random() * 20, // frames
          color: palette[i % palette.length],
        });
      }
      if (!this.running) {
        this.running = true;
        requestAnimationFrame(() => this.tick());
      }
    },

    tick() {
      const { ctx, canvas } = this;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      this.list = this.list.filter((p) => p.life > 0);
      this.list.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.25; // gravity
        p.life -= 1;
        // Snap to the particle's own grid so movement looks stepped, like a sprite.
        const s = p.size;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x / s) * s, Math.round(p.y / s) * s, s, s);
      });
      if (this.list.length) requestAnimationFrame(() => this.tick());
      else this.running = false;
    },

    // Any element with data-px-burst sprays particles when pressed (mouse, touch or keyboard).
    bind() {
      document.addEventListener('pointerdown', (e) => {
        if (e.target.closest('[data-px-burst]')) this.burst(e.clientX, e.clientY);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target.closest && e.target.closest('[data-px-burst]');
        if (!el) return;
        const r = el.getBoundingClientRect();
        this.burst(r.left + r.width / 2, r.top + r.height / 2);
      });
    },
  };

  /* ------------------------------------------------------------------
   * 6. Pixelated images
   *   <img src="a.jpg" alt="..." data-px-pixelate="16">                     resolves on hover / focus
   *   <img src="a.jpg" alt="..." data-px-pixelate="16" data-px-reveal="view"> resolves once when scrolled into view
   * The hover target is the nearest [data-px-reveal-host], link or button, else the image itself.
 * On touch screens (no hover) every pixelated image uses the scroll-into-view reveal.
   * SVG sources need width and height attributes, otherwise the browser reports a size of 0.
   * ------------------------------------------------------------------ */
  const pixelate = {
    init(scope = document) {
      scope.querySelectorAll('img[data-px-pixelate]').forEach((img) => {
        if (img.dataset.pxReady) return;
        img.dataset.pxReady = 'true';
        if (img.complete && img.naturalWidth) setupPixelImage(img);
        else img.addEventListener('load', () => setupPixelImage(img), { once: true });
      });
    },
  };

  // Source rectangle that mimics object-fit: cover.
  function coverRect(iw, ih, w, h) {
    const scale = Math.max(w / iw, h / ih);
    const cw = w / scale;
    const ch = h / scale;
    return [(iw - cw) / 2, (ih - ch) / 2, cw, ch];
  }

  function setupPixelImage(img) {
    const startBlock = Math.max(2, parseInt(img.dataset.pxPixelate, 10) || 16);
    const levels = []; // e.g. 16 → [16, 8, 4, 2, 1]
    for (let b = startBlock; b > 1; b = Math.floor(b / 2)) levels.push(b);
    levels.push(1);
    const sharp = levels.length - 1;

    // Wrap the image so a canvas can sit exactly on top of it.
    const frame = document.createElement('span');
    frame.className = 'px-frame';
    img.parentNode.insertBefore(frame, img);
    frame.appendChild(img);
    const canvas = document.createElement('canvas');
    canvas.className = 'px-pixelated';
    canvas.setAttribute('aria-hidden', 'true'); // the <img> keeps its alt text
    frame.appendChild(canvas);
    const small = document.createElement('canvas');

    let index = 0;
    let timer = null;

    function draw() {
      const w = Math.round(img.clientWidth);
      const h = Math.round(img.clientHeight);
      if (!w || !h) return;
      const block = levels[index];
      canvas.width = w;
      canvas.height = h;
      // At full detail hide the canvas and show the real, sharp image.
      canvas.style.opacity = block === 1 ? '0' : '1';
      if (block === 1) return;
      const sw = Math.ceil(w / block);
      const sh = Math.ceil(h / block);
      small.width = sw;
      small.height = sh;
      const [sx, sy, sWidth, sHeight] = coverRect(img.naturalWidth, img.naturalHeight, w, h);
      small.getContext('2d').drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sw, sh);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, sw, sh, 0, 0, sw * block, sh * block);
    }

    // Move one level at a time toward `target`. The visible stepping is what makes it feel 8-bit.
    function goTo(target) {
      clearInterval(timer);
      if (prefersReducedMotion()) {
        index = target;
        draw();
        return;
      }
      timer = setInterval(() => {
        if (index === target) {
          clearInterval(timer);
          return;
        }
        index += index < target ? 1 : -1;
        draw();
      }, 70);
    }

    // Touch screens have no hover, so there the image always resolves when scrolled into view.
    const revealOnView = img.dataset.pxReveal === 'view' || !global.matchMedia('(hover: hover)').matches;
    if (revealOnView && 'IntersectionObserver' in global) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            goTo(sharp);
            io.disconnect();
          }
        },
        { threshold: 0.5 }
      );
      io.observe(frame);
    } else {
      const host = img.closest('[data-px-reveal-host], a, button') || frame;
      host.addEventListener('pointerenter', () => goTo(sharp));
      host.addEventListener('pointerleave', () => goTo(0));
      host.addEventListener('focusin', () => goTo(sharp));
      host.addEventListener('focusout', () => goTo(0));
    }

    if ('ResizeObserver' in global) new ResizeObserver(draw).observe(img);
    else global.addEventListener('resize', draw);
    draw();
  }

  /* ------------------------------------------------------------------
   * 7. Typewriter
   * <h1 data-px-type>Hello, I build things.</h1>
   * Types the text with a blinking block caret. The untyped part is kept as invisible text,
   * so the layout never jumps. Screen readers get the full sentence at once via aria-label.
   * ------------------------------------------------------------------ */
  function typewriter(el, { speed = 45, delay = 300, sfx = true } = {}) {
    const text = el.dataset.pxText || el.textContent.trim();
    el.dataset.pxText = text;
    el.setAttribute('aria-label', text);
    el.textContent = '';

    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    const typed = document.createElement('span');
    const caret = document.createElement('span');
    caret.className = 'px-caret px-caret--float'; // absolutely positioned, so it never causes a line wrap
    const rest = document.createElement('span');
    rest.className = 'px-type-rest';
    visual.append(typed, caret, rest);
    el.appendChild(visual);

    if (prefersReducedMotion()) {
      typed.textContent = text;
      return Promise.resolve();
    }
    rest.textContent = text;
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        i++;
        typed.textContent = text.slice(0, i);
        rest.textContent = text.slice(i);
        if (sfx && text[i - 1] !== ' ') sound.play('type');
        if (i < text.length) setTimeout(step, speed);
        else resolve();
      };
      setTimeout(step, delay);
    });
  }

  /* ------------------------------------------------------------------
   * 8. Easter eggs & achievements
   * ------------------------------------------------------------------ */
  const eggs = {
    // Calls `callback` when `keys` are pressed in order. Returns a function that stops listening.
    sequence(keys, callback) {
      const wanted = keys.map((k) => (k.length === 1 ? k.toLowerCase() : k));
      const recent = [];
      const onKey = (e) => {
        if (isTypingTarget(e.target)) return;
        recent.push(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        if (recent.length > wanted.length) recent.shift();
        if (recent.length === wanted.length && wanted.every((k, i) => recent[i] === k)) {
          recent.length = 0;
          callback();
        }
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    },

    // ↑ ↑ ↓ ↓ ← → ← → B A
    konami(callback) {
      return this.sequence(
        ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'],
        callback
      );
    },

    // Typing a secret word anywhere outside a form field, e.g. eggs.word('pixel', ...).
    word(word, callback) {
      return this.sequence([...word], callback);
    },

    // Clicking `el` `times` times in a row, with less than `gap` ms between clicks.
    clicks(el, times, callback, gap = 600) {
      let count = 0;
      let last = 0;
      el.addEventListener('click', () => {
        const now = Date.now();
        count = now - last < gap ? count + 1 : 1;
        last = now;
        if (count === times) {
          count = 0;
          callback();
        }
      });
    },

    // Fires once when the visitor scrolls to the very bottom (not on load for short pages).
    bottom(callback) {
      const start = () => {
        const sentinel = document.createElement('div');
        sentinel.setAttribute('aria-hidden', 'true');
        sentinel.style.height = '1px';
        document.body.appendChild(sentinel);
        const io = new IntersectionObserver((entries) => {
          if (entries[0].isIntersecting) {
            io.disconnect();
            callback();
          }
        });
        io.observe(sentinel);
      };
      global.addEventListener('scroll', start, { once: true, passive: true });
    },

    // Fires after `ms` milliseconds without any input, then again after the next idle period.
    idle(ms, callback) {
      let timer;
      const reset = () => {
        clearTimeout(timer);
        timer = setTimeout(callback, ms);
      };
      ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((type) =>
        global.addEventListener(type, reset, { passive: true })
      );
      reset();
    },
  };

  const achievements = {
    unlocked: new Set(store.get('px-achievements', [])),

    // Shows a toast and plays a sound the first time. Returns false if it was already unlocked.
    unlock(id, title, { description = '', sfx = 'coin', icon: iconName = 'star' } = {}) {
      if (this.unlocked.has(id)) return false;
      this.unlocked.add(id);
      store.set('px-achievements', [...this.unlocked]);
      toast(title, { label: 'Achievement unlocked', description, icon: iconName });
      sound.play(sfx);
      document.dispatchEvent(
        new CustomEvent('px:achievement', { detail: { id, title, total: this.unlocked.size } })
      );
      return true;
    },
    has(id) {
      return this.unlocked.has(id);
    },
    count() {
      return this.unlocked.size;
    },
    reset() {
      this.unlocked.clear();
      store.set('px-achievements', []);
    },
  };

  // Small notification in the corner. Text goes in with textContent, so it is never parsed as HTML.
  function toast(title, { label = '', description = '', icon: iconName = 'star', duration = 3200 } = {}) {
    let stack = document.querySelector('.px-toasts');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'px-toasts';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    const item = document.createElement('div');
    item.className = 'px-toast';
    item.innerHTML = icon(iconName, { size: 32 }); // markup built from the trusted icon grids

    const text = document.createElement('div');
    const addLine = (className, value) => {
      if (!value) return;
      const line = document.createElement('div');
      line.className = className;
      line.textContent = value;
      text.appendChild(line);
    };
    addLine('px-toast__label', label);
    addLine('px-toast__title', title);
    addLine('px-toast__desc', description);
    item.appendChild(text);
    stack.appendChild(item);

    setTimeout(() => {
      item.classList.add('is-leaving');
      setTimeout(() => item.remove(), 300);
    }, duration);
  }

  /* ------------------------------------------------------------------
   * 9. init()
   * ------------------------------------------------------------------ */
  function init({ cursor: useCursor = true, sound: useSound = true, particles: useParticles = true } = {}) {
    renderIcons();
    pixelate.init();
    if (useCursor) cursor.install();
    if (useSound) sound.bind();
    if (useParticles) particles.bind();
    document.querySelectorAll('[data-px-type]').forEach((el) => typewriter(el));
  }

  global.PixelKit = {
    init,
    icon,
    renderIcons,
    spriteURL,
    cursor,
    sound,
    particles,
    pixelate,
    typewriter,
    eggs,
    achievements,
    toast,
    store,
  };
})(window);
