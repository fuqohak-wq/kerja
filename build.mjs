import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.join(__dirname, 'public');

fs.mkdirSync(outDir, { recursive: true });

// Copy only public frontend files into public/ (never copy server/, api/, package.json, or rules)
const copies = [
  { from: 'index.html', to: 'index.html' },
  { from: 'scripts', to: 'scripts' },
  { from: 'styles', to: 'styles' },
  { from: 'firebase-applet-config.json', to: 'firebase-applet-config.json' }
];

for (const item of copies) {
  const src = path.join(__dirname, item.from);
  const dest = path.join(outDir, item.to);
  if (!fs.existsSync(src)) continue;

  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true });
  } else {
    fs.copyFileSync(src, dest);
  }
}

console.log('Built public/ output directory successfully.');
