// Facts for one ITU-T E.164 country calling code. Populated by
// scripts/calling-codes/compile.py from the vendored sources. The page
// copy reads this file; it does not invent codes, names, trunk prefixes,
// examples or time zones.

export type Idd =
  | { kind: 'digits'; display: string }
  | { kind: 'pause'; display: string; before: string; after: string }
  | { kind: 'carrier'; display: null }
  | { kind: 'none'; display: null };

export interface DialExample {
  raw: string;
  national: string;
  subscriber: string;
  domestic: string;
  lengths: number[];
  trunkOptional: boolean;
}

export interface Territory {
  region: string;
  globalService: boolean;
  main: boolean;
  trunk: string | null;
  idd: Idd;
  fixed: DialExample | null;
  mobile: DialExample | null;
  timeZones: string[];
  iso2: string | null;
  iso3: string | null;
  isoAssigned: boolean;
  nameEn: string | null;
  nameEs: string | null;
  nameSv: string | null;
  nameSource: string;
}

export interface ServiceDesignation {
  nameEn: string | null;
  nameEs: string | null;
  nameSv: string | null;
  nameSvSource: string;
}

export interface CallingCode {
  code: string;
  worldZone: number;
  ituStatus: 'assigned' | 'reserved' | 'lib-only';
  ituNotes: string[];
  ituNamesEn: string[];
  ituNamesEs: string[];
  territories: Territory[];
  service: ServiceDesignation | null;
}

export interface E164File {
  codeCount: number;
  territoryCount: number;
  sources: {
    itu: string;
    ituEs: string;
    libphonenumberCommit: string;
    cldr: string;
    tz: string;
    iso: string;
    retrieved: string;
  };
  codes: CallingCode[];
}

export type CallingLocale = 'es' | 'sv';

export interface CallingLink {
  href: string;
  anchor: string;
  detail: string;
}

export interface CallingSection {
  heading: string;
  paragraphs: string[];
}

export interface CallingFaq {
  question: string;
  answer: string;
}

export interface CallingPageModel {
  kind: 'detail' | 'hub';
  locale: CallingLocale;
  code: string | null;
  htmlLang: 'es-ES' | 'sv-SE';
  title: string;
  description: string;
  h1: string;
  kicker: string;
  canonicalPath: string;
  alternates: { hreflang: string; href: string }[];
  breadcrumbs: { name: string; path: string }[];
  answer: string;
  facts: { label: string; value: string }[];
  sections: CallingSection[];
  faqs: CallingFaq[];
  related: CallingLink[];
  groups: { heading: string; links: CallingLink[] }[];
  numberHref: string | null;
  numberLabel: string | null;
  otherHref: string;
  otherLabel: string;
  hubHref: string;
  hubLabel: string;
  sourcesHeading: string;
  sourcesParagraphs: string[];
  /** Visible body used for uniqueness checks, without the shared source line. */
  bodyText: string;
}
