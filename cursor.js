/* Soft themed arrow cursor. Replaces PixelKit.cursor.refresh so the cursor
 * follows the page theme (system / light / dark, and the Theme button). */
(function () {
  'use strict';
  if (!window.PixelKit || !window.PixelKit.cursor) return;

  var cursor = window.PixelKit.cursor;
  var root = document.documentElement;
  var probe = null;

  // Arrow in a 24x24 box. The tip is at (3, 2), which is also the hotspot.
  var ARROW = 'M3 2 L3 18.4 L7.2 14.6 L10 20.8 L12.8 19.6 L10.1 13.6 L15.6 13.6 Z';

  // Tokens are light-dark() strings, so resolve them through a hidden element.
  function resolve(token, fallback) {
    if (!probe) {
      probe = document.createElement('span');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;';
      (document.body || root).appendChild(probe);
    }
    probe.style.color = fallback;
    probe.style.color = 'var(' + token + ', ' + fallback + ')';
    return getComputedStyle(probe).color || fallback;
  }

  function svgURL(fill, outline) {
    var svg =
      "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>" +
      "<path d='" + ARROW + "' transform='translate(0.8 1.2)' fill='rgb(0,0,0)' fill-opacity='0.18' " +
      "stroke='rgb(0,0,0)' stroke-opacity='0.12' stroke-width='2.5' stroke-linejoin='round' stroke-linecap='round'/>" +
      "<path d='" + ARROW + "' fill='" + fill + "' fill-opacity='0.92' stroke='" + outline + "' " +
      "stroke-opacity='0.85' stroke-width='1.5' stroke-linejoin='round' stroke-linecap='round'/>" +
      '</svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  cursor.refresh = function () {
    if (!this.enabled) return;
    var text = resolve('--on-surface', '#1a1a1a');
    var surface = resolve('--surface', '#ffffff');
    var primary = resolve('--primary', '#3b6ef5');
    root.style.setProperty('--px-cursor', 'url("' + svgURL(text, surface) + '") 3 2, auto');
    root.style.setProperty('--px-cursor-hover', 'url("' + svgURL(primary, surface) + '") 3 2, pointer');
  };

  function redraw() {
    requestAnimationFrame(function () { cursor.refresh(); });
  }

  new MutationObserver(redraw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);
  if (document.readyState === 'complete') redraw();
  else window.addEventListener('load', redraw);
})();
