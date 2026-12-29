/*
 * page.js — page-specific behaviour. The kit files stay untouched.
 *
 * Sections
 *   1. Placeholder images
 *   2. Start the kit
 *   3. Mobile menu
 *   4. Active nav link (follows the section you are reading)
 *   5. Skill meters fill when scrolled into view
 *   6. Easter eggs & achievements
 */

/* ---------- 1. Placeholder images (replace with real <img src="..."> later) ---------- */
const SCENES = {
  sunset: '<rect width="640" height="480" fill="url(#sky)"/><circle cx="430" cy="250" r="110" fill="#ffd166"/><rect y="330" width="640" height="150" fill="#2b2d42"/>',
  peaks: '<rect width="640" height="480" fill="#bde0fe"/><polygon points="0,400 180,140 330,400" fill="#577590"/><polygon points="220,400 430,90 640,400" fill="#43aa8b"/><rect y="390" width="640" height="90" fill="#f8f9fa"/>',
  sea: '<rect width="640" height="480" fill="#0b132b"/><circle cx="160" cy="120" r="50" fill="#f1faee"/><rect y="300" width="640" height="180" fill="#1c2541"/><rect y="340" width="640" height="16" fill="#3a506b"/><rect y="390" width="640" height="16" fill="#3a506b"/>',
};
const SKY_DEFS = '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7b54"/><stop offset="1" stop-color="#ffb26b"/></linearGradient></defs>';
document.querySelectorAll('img[data-scene]').forEach((img) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">${SKY_DEFS}${SCENES[img.dataset.scene]}</svg>`;
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
});

/* ---------- 2. Start the kit ---------- */
PixelKit.init({ cursor: true, sound: true, particles: true });

/* ---------- 3. Mobile menu ---------- */
const nav = document.getElementById('nav');
const menuBtn = document.getElementById('menu-btn');

function setMenu(open) {
  nav.classList.toggle('is-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menuBtn.querySelector('[data-px-icon]').dataset.pxIcon = open ? 'close' : 'menu';
  PixelKit.renderIcons(menuBtn);
}
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
nav.addEventListener('click', (e) => {
  if (e.target.closest('a')) setMenu(false); // close after choosing a section
});

/* ---------- 4. Active nav link ---------- */
// A section counts as "current" once its top has reached 40% down the screen,
// and the last section wins when you hit the bottom of the page.
const navLinks = [...nav.querySelectorAll('a')];
const navSections = navLinks.map((a) => document.querySelector(a.getAttribute('href')));

function updateActive() {
  const trigger = window.innerHeight * 0.4;
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  let current = null;
  navSections.forEach((section) => {
    if (section.getBoundingClientRect().top <= trigger) current = section;
  });
  if (atBottom) current = navSections[navSections.length - 1];

  const id = current ? current.id : null;
  navLinks.forEach((a) => {
    const active = !!id && a.getAttribute('href') === '#' + id;
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', updateActive, { passive: true });
window.addEventListener('resize', updateActive);
updateActive();

/* ---------- 5. Skill meters fill when scrolled into view ---------- */
const meters = document.querySelectorAll('.px-meter[data-value]');
const meterObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.style.setProperty('--value', entry.target.dataset.value);
    meterObserver.unobserve(entry.target);
  });
}, { threshold: 0.6 });
meters.forEach((m) => meterObserver.observe(m));

/* ---------- 6. Easter eggs & achievements: 5 secrets ---------- */
const SECRETS = ['konami', 'pixel', 'logo', 'bottom', 'sound'];
const found = document.getElementById('found');
const updateFound = () => {
  found.textContent = SECRETS.filter((id) => PixelKit.achievements.has(id)).length;
};
document.addEventListener('px:achievement', updateFound);
updateFound();

// 1. Konami code: confetti of pixels across the screen.
PixelKit.eggs.konami(() => {
  for (let i = 0; i < 6; i++) {
    setTimeout(() => PixelKit.particles.burst(Math.random() * innerWidth, Math.random() * innerHeight * 0.6, { count: 24 }), i * 120);
  }
  PixelKit.sound.play('powerup');
  PixelKit.achievements.unlock('konami', 'Old school', { description: '↑↑↓↓←→←→BA', sfx: 'coin' });
});

// 2. Type "pixel" anywhere: headings switch to the pixel font (type it again to switch back).
PixelKit.eggs.word('pixel', () => {
  document.body.classList.toggle('pixel-mode');
  PixelKit.sound.play('jump');
  PixelKit.achievements.unlock('pixel', 'Pixel perfect', { description: 'You typed the magic word' });
});

// 3. Click the logo 5 times quickly: it hops.
const logo = document.getElementById('logo');
logo.addEventListener('click', () => {
  logo.classList.remove('is-hopping');
  void logo.offsetWidth; // restart the animation
  logo.classList.add('is-hopping');
});
PixelKit.eggs.clicks(logo, 5, () => {
  PixelKit.achievements.unlock('logo', 'Persistent', { description: 'Clicked the logo 5 times' });
});

// 4. Scroll to the very bottom.
PixelKit.eggs.bottom(() => {
  PixelKit.achievements.unlock('bottom', 'Explorer', { description: 'Reached the end of the page' });
});

// 5. Turn the sound on.
document.addEventListener('px:sound', (e) => {
  if (e.detail.enabled) {
    PixelKit.achievements.unlock('sound', 'Turn it up', { description: 'Sound effects on' });
  }
});
