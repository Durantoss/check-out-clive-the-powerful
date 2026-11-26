import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const pages = ['index.html', 'clive-chat.html', 'career-radar.html'];
const hash = createHash('sha256');
const sources = pages.map(path => readFileSync(path, 'utf8'));
const asset = /\b(src|href)="(\/[\w-]+\.(?:js|css))"/g;
const assets = new Set(sources.flatMap(html => Array.from(html.matchAll(asset), match => match[2])));
for (const source of sources) hash.update(source);
for (const path of [...assets].sort()) hash.update(readFileSync('.' + path));
const release = process.env.DEPLOY_ID || hash.digest('hex').slice(0, 20);
if (!/^[\w-]+$/.test(release)) throw new Error('Invalid release identifier');

for (const [i, html] of sources.entries()) {
  const stamped = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="clive-release" content="' + release + '">')
    .replace(asset, (_, attr, path) => attr + '="' + path + '?v=' + release + '"');
  writeFileSync(pages[i], stamped);
}
writeFileSync('clive-release.json', JSON.stringify({ release }));
