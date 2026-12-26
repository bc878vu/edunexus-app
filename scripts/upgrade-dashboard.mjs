import fs from 'node:fs';

const file = 'src/App.js';
let source = fs.readFileSync(file, 'utf8');

if (!source.includes('getCountFromServer')) {
  source = source.replace(
    /getDoc, setDoc, arrayUnion/,
    'getDoc, setDoc, arrayUnion, getCountFromServer'
  );
}
if (!source.includes('ArrowUpRight')) {
  source = source.replace(
    /Clock,\n  Minus,/,
    'Clock,\n  Minus,\n  ArrowUpRight,'
  );
}

const start = source.indexOf('const HomePage = ');
const end = source.indexOf('// 14. Floating AI Chat', start);
if (start < 0 || end < 0) throw new Error('Dashboard patch target not found');

const dashboard = fs.readFileSync('scripts/dashboard.patch.txt', 'utf8');

source = source.slice(0, start) + dashboard + '\n\n' + source.slice(end);
fs.writeFileSync(file, source, 'utf8');
console.log('EduNexus responsive dashboard upgrade applied.');

// Banner assets are stored as base64 text so they can travel through the
// text-only GitHub push path; decode them into public/ before every build.
for (const [src, dest] of [
  ['public/edunexus-banner.mp4.b64.txt', 'public/edunexus-banner.mp4'],
  ['public/edunexus-banner-poster.jpg.b64.txt', 'public/edunexus-banner-poster.jpg'],
]) {
  if (fs.existsSync(src)) fs.writeFileSync(dest, Buffer.from(fs.readFileSync(src, 'utf8').trim(), 'base64'));
}
console.log('EduNexus banner assets decoded.');
