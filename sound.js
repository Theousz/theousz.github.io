/* Soft sounds ("A: Soft tap", from .team/design/soft-sounds.html).
 * Replaces the 8-bit PixelKit sounds. Load after assets/pixel-kit.js and before page.js.
 * Sound stays OFF by default (the kit keeps that in localStorage 'px-sound').
 * Hover and typing are silent; clicks are a soft tap. */
(function () {
  'use strict';
  var kit = window.PixelKit;
  if (!kit || !kit.sound) { return; }
  var s = kit.sound;

  s.volume = 0.21; // demo: 35% of 0.6

  // Put a compressor between the kit's master gain and the speakers, once.
  var routed = false;
  function route() {
    if (routed || !s.ctx || !s.master) { return; }
    var c = s.ctx;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 6;
    comp.ratio.value = 12;
    comp.attack.value = 0.002;
    comp.release.value = 0.1;
    s.master.disconnect();
    s.master.connect(comp);
    comp.connect(c.destination);
    routed = true;
  }

  var kitUnlock = s.unlock;
  s.unlock = function () {
    kitUnlock.call(s);
    route();
  };

  // One enveloped tone; ramps to near zero before stop, so no click.
  function tone(opt) {
    var c = s.ctx;
    var t0 = c.currentTime + 0.005 + (opt.start || 0);
    var dur = opt.dur;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(opt.peak, t0 + (opt.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var out = g;
    if (opt.lowpass) {
      var f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = opt.lowpass; f.Q.value = 0.5;
      g.connect(f); out = f;
    }
    out.connect(s.master);
    var o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(opt.freq, t0);
    if (opt.glideTo) { o.frequency.exponentialRampToValueAtTime(opt.glideTo, t0 + dur); }
    o.connect(g);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function click() { tone({ freq: 520, glideTo: 440, dur: 0.06, peak: 0.5, lowpass: 1800 }); }
  function toggle() {
    tone({ freq: 523, dur: 0.09, peak: 0.35, lowpass: 2000 });
    tone({ freq: 784, start: 0.08, dur: 0.14, peak: 0.35, lowpass: 2000 });
  }
  function success() {
    tone({ freq: 523, dur: 0.16, peak: 0.3, lowpass: 2200 });
    tone({ freq: 659, start: 0.12, dur: 0.16, peak: 0.3, lowpass: 2200 });
    tone({ freq: 784, start: 0.24, dur: 0.45, peak: 0.32, lowpass: 2200 });
  }

  // Kit names -> soft sounds. Anything not listed ('blip', 'type', 'error', unknown) is silent.
  var MAP = {
    select: click, back: click,
    toggle: toggle, jump: toggle,
    coin: success, powerup: success
  };

  s.play = function (name) {
    if (!this.enabled || !this.ctx) { return; }
    var fn = MAP[name];
    if (!fn) { return; }
    route();
    fn();
  };

  // Header button text, kept in sync with the kit's 'px:sound' event.
  function label() {
    var btn = document.getElementById('soundBtn');
    if (!btn) { return; }
    var on = !!s.enabled;
    btn.textContent = on ? 'Sound on' : 'Sound off';
    btn.setAttribute('aria-pressed', String(on));
  }
  document.addEventListener('px:sound', label);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', label);
  } else {
    label();
  }
})();
