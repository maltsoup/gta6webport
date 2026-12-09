#!/usr/bin/env node
// Regenerates the video manifests and external image URLs from media-map.json.
// Run after editing media-map.json (for example, after uploading media to a new host).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const map = JSON.parse(readFileSync(resolve(root, 'media-map.json'), 'utf8'));

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function replaceManifest(file, expression) {
  const path = resolve(root, file);
  const source = readFileSync(path, 'utf8');
  const pattern = /^const GTGTA_MEDIA_CDN = .*;$/m;
  if (!pattern.test(source)) throw new Error(`Manifest line not found in ${file}`);
  writeFileSync(path, source.replace(pattern, expression));
}

const sources = Object.fromEntries(
  Object.entries(map.videos).map(([name, video]) => [name, video.url])
);
const launchManifest = {
  origin: '',
  revision: map.revision,
  sources
};
replaceManifest('launch.js', `const GTGTA_MEDIA_CDN = ${JSON.stringify(launchManifest)};`);

const films = Object.fromEntries(
  Object.entries(map.videos).map(([name, video]) => [name, {
    path: video.url,
    size: video.size,
    etag: `"${map.revision}-${name}"`,
    segments: [],
    legacy: video.url
  }])
);
const workerManifest = {
  origin: '',
  segmentSize: 50331648,
  films
};
replaceManifest('media-worker.js', `const GTGTA_MEDIA_CDN = ${JSON.stringify(workerManifest)};`);

for (const file of ['index.html', 'launch.css']) {
  const path = resolve(root, file);
  let source = readFileSync(path, 'utf8');
  for (const [name, url] of Object.entries(map.images)) {
    const pattern = new RegExp(
      `(?:https?:\\/\\/[^"'\\s)]+\\/assets\\/|assets\\/)${escapeRegExp(name)}`,
      'g'
    );
    source = source.replace(pattern, url);
  }
  if (file === 'index.html') {
    source = source.replace(
      /(<link rel="canonical" href=")[^"]*(")/,
      `$1${map.site}$2`
    );
    source = source.replace(
      /(<meta property="og:url" content=")[^"]*(")/,
      `$1${map.site}$2`
    );
  }
  writeFileSync(path, source);
}

console.log(`Media manifests rebuilt: ${Object.keys(sources).length} videos, ${Object.keys(map.images).length} images.`);
