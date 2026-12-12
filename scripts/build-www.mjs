// Copies the game into www/ for Capacitor (Android / iOS). There is no bundler: the web build IS the source.
import fs from 'node:fs';
const out = 'www';
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
for (const f of ['index.html', 'style.css', 'src', 'vendor']) fs.cpSync(f, `${out}/${f}`, { recursive: true });
console.log('www/ ready');
