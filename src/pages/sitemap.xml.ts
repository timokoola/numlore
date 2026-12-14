// Sitemap. Curated + notable URLs only — longtail (algorithmic 5–6 digit
// pages) are deliberately excluded per the indexability rules.

import type { APIRoute } from 'astro';
import { listCuratedWordIds } from '../lib/entries';
import { listCategories } from '../lib/categories';
import { listIndexableNumberIds } from '../lib/mnemonics';
import { listCallingPaths } from '../lib/calling-codes/source';

export const prerender = true;

const STATIC_PATHS = ['/', '/about', '/credits', '/privacy', '/submit', '/systems', '/n', '/w', '/c'];
const SYSTEM_SLUGS = ['major', 'keypad', 'leet', 'cultural'];

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export const GET: APIRoute = async ({ site }) => {
  const origin = (site ?? new URL('https://numlore.com')).origin;

  const urls: string[] = [];
  urls.push(...STATIC_PATHS);
  urls.push(...SYSTEM_SLUGS.map((s) => `/systems/${s}`));
  urls.push(...listCategories().map((c) => `/c/${c.slug}`));
  urls.push(...listCuratedWordIds().map((w) => `/w/${encodeURIComponent(w)}`));
  // Only indexable numbers: plain 0–9999 longtail pages are noindex and
  // listing them here sent Google ~10k pages it was told not to index.
  urls.push(...listIndexableNumberIds().map((n) => `/n/${encodeURIComponent(n)}`));
  urls.push(...listCallingPaths());

  // Emit the canonical form (trailing slash); the bare form either 308s
  // (prebuilt pages) or serves a duplicate (SSR pages).
  const withSlash = (path: string) => (path.endsWith('/') ? path : `${path}/`);

  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!-- UTF-8: Espa\u00f1a, M\u00e1laga, M\u00e9xico, Per\u00fa, n\u00f3mero, pa\u00eds, \u00bfde qu\u00e9 pa\u00eds es? \u00a1s\u00ed! \u00c5land, \u00e5, G\u00f6teborg, \u00e4r. -->\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((path) => `  <url><loc>${xmlEscape(origin + withSlash(path))}</loc></url>`).join('\n') +
    '\n</urlset>\n';

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
