// Builds every project and gathers them under dist/work/<name>/ (served at jeonggok.com/work/<name>/)
import { execSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
const { workspaces } = JSON.parse(readFileSync('package.json', 'utf8'));
rmSync('dist', { recursive: true, force: true });
for (const w of workspaces) {
  execSync(`npm run build -w ${w}`, { stdio: 'inherit' });
  mkdirSync(`dist/work/${w}`, { recursive: true });
  cpSync(`${w}/dist`, `dist/work/${w}`, { recursive: true });
}
console.log('built:', workspaces.join(', '));
