#!/usr/bin/env tsx
// Confirms the built Spanish and Swedish calling-code pages, their JSON-LD
// and the sitemap are UTF-8. Fails if the required letters are missing or if
// a Latin-1 misread of UTF-8 (mojibake) shows up.

import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const ES = ['ñ', 'á', 'é', 'í', 'ó', 'ú', '¿', '¡'];
const SV = ['å', 'ä', 'ö', 'Å'];
const MOJIBAKE = /Ã[\u0080-\u00BF]|Â¿|Â¡|\uFFFD/;

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function fail(message: string): never {
  console.error(`check-utf8: ${message}`);
  process.exit(1);
}

const esFiles = walk(path.join(DIST, 'es', 'prefijo')).filter((file) => file.endsWith('.html'));
const svFiles = walk(path.join(DIST, 'sv', 'landsnummer')).filter((file) => file.endsWith('.html'));
if (esFiles.length < 200) fail(`expected the Spanish calling pages in dist, found ${esFiles.length}`);
if (svFiles.length < 200) fail(`expected the Swedish calling pages in dist, found ${svFiles.length}`);

const sitemap = walk(DIST).find((file) => path.basename(file) === 'sitemap.xml' || file.endsWith(`${path.sep}sitemap.xml${path.sep}index.html`));
if (!sitemap) fail('built sitemap not found');

function read(file: string): string {
  const buf = fs.readFileSync(file);
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    fail(`${file} has a UTF-8 BOM`);
  }
  return buf.toString('utf8');
}

function charsetFirst(html: string, file: string): void {
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const trimmed = head.replace(/^\s+/, '');
  if (!trimmed.startsWith('<meta charset="utf-8"')) {
    fail(`${file} charset is not the first head element: ${trimmed.slice(0, 80)}`);
  }
}

let esCorpus = '';
let svCorpus = '';
let esJson = '';
let svJson = '';

for (const file of esFiles) {
  const html = read(file);
  charsetFirst(html, file);
  if (MOJIBAKE.test(html)) fail(`mojibake in ${file}`);
  esCorpus += html;
  for (const block of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    const parsed = JSON.parse(block[1]) as unknown;
    esJson += JSON.stringify(parsed);
  }
}
for (const file of svFiles) {
  const html = read(file);
  charsetFirst(html, file);
  if (MOJIBAKE.test(html)) fail(`mojibake in ${file}`);
  svCorpus += html;
  for (const block of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    const parsed = JSON.parse(block[1]) as unknown;
    svJson += JSON.stringify(parsed);
  }
}

for (const ch of ES) {
  if (!esCorpus.includes(ch)) fail(`Spanish HTML is missing ${ch}`);
  if (!esJson.includes(ch)) fail(`Spanish JSON-LD is missing ${ch}`);
}
for (const ch of SV) {
  if (!svCorpus.includes(ch)) fail(`Swedish HTML is missing ${ch}`);
  if (!svJson.includes(ch)) fail(`Swedish JSON-LD is missing ${ch}`);
}

const titleEs = esCorpus.match(/<title>[^<]*<\/title>/g)?.join('\n') ?? '';
const titleSv = svCorpus.match(/<title>[^<]*<\/title>/g)?.join('\n') ?? '';
if (!/[¿áéíóúñ]/.test(titleEs)) fail('Spanish titles have none of ¿ á é í ó ú ñ');
if (!/[åäö]/i.test(titleSv)) fail('Swedish titles have none of å ä ö');

const xml = read(sitemap);
if (MOJIBAKE.test(xml)) fail(`mojibake in ${sitemap}`);
for (const ch of [...ES, ...SV]) {
  if (!xml.includes(ch)) fail(`sitemap is missing ${ch}`);
}

const routesPath = path.join(DIST, '_routes.json');
const routes = JSON.parse(fs.readFileSync(routesPath, 'utf8')) as { include: string[]; exclude: string[] };
const ruleCount = routes.include.length + routes.exclude.length;
if (ruleCount > 100) fail(`_routes.json has ${ruleCount} rules, over the 100-rule cap`);
if (!routes.exclude.includes('/sv/*')) fail('_routes.json does not exclude /sv/*');
if (!routes.exclude.includes('/es/*') && !routes.exclude.some((rule) => rule.startsWith('/es/'))) {
  fail('_routes.json does not exclude the Spanish calling-code pages');
}

console.log(`check-utf8: ${esFiles.length} es + ${svFiles.length} sv pages, sitemap ${path.relative(DIST, sitemap)}, charset first, no mojibake.`);
console.log(`check-utf8: _routes.json ${ruleCount} rules, exclude has /sv/*.`);
