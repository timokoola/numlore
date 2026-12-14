// Pure loader for the calling-code dataset. No Astro imports, so
// scripts/validate-pseo.ts can run it under tsx.

import raw from '../../../data/calling-codes/e164.json';
import type { CallingCode, CallingLocale, E164File, Territory } from './types';

const data = raw as E164File;

const byCode = new Map<string, CallingCode>();
for (const entry of data.codes) {
  if (byCode.has(entry.code)) {
    throw new Error(`duplicate calling code ${entry.code}`);
  }
  byCode.set(entry.code, entry);
}

export function datasetSources(): E164File['sources'] {
  return data.sources;
}

export function getAllCodes(): CallingCode[] {
  return data.codes;
}

export function getCode(code: string): CallingCode | undefined {
  return byCode.get(code);
}

export function geosOf(entry: CallingCode): Territory[] {
  return entry.territories.filter((territory) => !territory.globalService);
}

export function mainTerritory(entry: CallingCode): Territory | undefined {
  const geos = geosOf(entry);
  return geos.find((territory) => territory.main) ?? geos[0] ?? entry.territories[0];
}

export function pathFor(locale: CallingLocale, code?: string): string {
  const root = locale === 'es' ? '/es/prefijo/' : '/sv/landsnummer/';
  return code ? `${root}${code}/` : root;
}

export function listCallingPaths(): string[] {
  const paths = [pathFor('es'), pathFor('sv')];
  for (const entry of data.codes) {
    paths.push(pathFor('es', entry.code), pathFor('sv', entry.code));
  }
  return paths;
}

/** Closest codes in the same ITU world zone, then the numeric neighbours. */
export function relatedCodes(code: string, limit = 5): CallingCode[] {
  const entry = byCode.get(code);
  if (!entry) return [];
  const value = Number(code);
  const sameZone = data.codes.filter((other) => other.code !== code && other.worldZone === entry.worldZone);
  sameZone.sort((a, b) => Math.abs(Number(a.code) - value) - Math.abs(Number(b.code) - value));
  if (sameZone.length >= limit) return sameZone.slice(0, limit);
  const rest = data.codes.filter((other) => other.code !== code && other.worldZone !== entry.worldZone);
  rest.sort((a, b) => Math.abs(Number(a.code) - value) - Math.abs(Number(b.code) - value));
  return [...sameZone, ...rest].slice(0, limit);
}

export function codesInZone(zone: number): CallingCode[] {
  return data.codes.filter((entry) => entry.worldZone === zone);
}
