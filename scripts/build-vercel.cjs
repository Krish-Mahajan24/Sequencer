const { cpSync, existsSync, mkdirSync, rmSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const frontendDist = path.join(root, 'FE', 'dist');
const output = path.join(root, 'public');

if (!existsSync(frontendDist)) {
  throw new Error('FE/dist not found. Run `npm run build --prefix FE` first.');
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

// Vercel serves only public/ through its CDN. Copy the built React bundle
// so backend source, environment files and tests stay private.
cpSync(frontendDist, output, { recursive: true });
cpSync(frontendDist, path.join(output, 'frontend'), { recursive: true });
console.log('Built React frontend at / and /frontend/ for Vercel.');

// Publish only the historical frontend, never its backend or environment.
cpSync(path.join(root, 'CE1', 'frontend'), path.join(output, 'CE1'), { recursive: true });
