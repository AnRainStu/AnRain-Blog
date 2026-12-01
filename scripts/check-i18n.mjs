import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

const messages = JSON.parse(readFileSync('src/messages.json', 'utf8'));
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(astro|tsx?|js)$/.test(path)) files.push(path);
  }
};
walk('src');

const keys = new Set();
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*(["'])([^"']+)\1/g)) keys.add(match[2]);
}

const missing = [...keys].filter((key) => !messages[key]);
if (missing.length) {
  console.error(`Missing translations (${missing.length}):`);
  for (const key of missing) console.error(`  ${key}`);
  process.exit(1);
}
console.log(`i18n keys: ${keys.size} used, all translated`);
