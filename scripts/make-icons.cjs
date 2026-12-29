// Redraws the app icons. Needs sharp: npx -p sharp node scripts/make-icons.cjs
const sharp = require('sharp');
const route = (w) => `<path d="M300 742 C300 610 470 640 512 512 C554 384 724 414 724 282" fill="none" stroke="${w ? '#fff' : '#fff'}" stroke-width="86" stroke-linecap="round"/>`;
const mark = (mono, s = 1) => `<g transform="translate(512 512) scale(${s}) translate(-512 -512)">${route()}<circle cx="300" cy="742" r="${mono ? 0 : 26}" fill="#12312E"/><circle cx="724" cy="282" r="92" fill="${mono ? '#fff' : '#C2114B'}" stroke="#fff" stroke-width="${mono ? 0 : 34}"/></g>`;
const svg = (body, bg) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${bg ? '<rect width="1024" height="1024" fill="#12312E"/>' : ''}${body}</svg>`);
const out = (f, b, bg, size = 1024) => sharp(svg(b, bg)).resize(size, size).png({ compressionLevel: 9 }).toFile(`assets/${f}`);
Promise.all([
  out('icon.png', mark(false), true),
  out('android-icon-foreground.png', mark(false, 0.68), false),
  out('android-icon-monochrome.png', mark(true, 0.68), false),
  out('splash-icon.png', mark(false, 0.8), false, 512),
  out('notification-icon.png', mark(true, 1.2), false, 96),
  out('favicon.png', mark(false), true, 48),
]);
