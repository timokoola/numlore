// Spanish (es-ES) and Swedish (sv-SE) copy for the calling-code pages.
// Sentences are built from the dataset. Shared wording stays short so the
// code, the names and the dial strings are what differ from page to page.

import {
  codesInZone,
  datasetSources,
  geosOf,
  getAllCodes,
  getCode,
  mainTerritory,
  pathFor,
  relatedCodes,
} from './source';
import type {
  CallingCode,
  CallingFaq,
  CallingLink,
  CallingLocale,
  CallingPageModel,
  CallingSection,
  DialExample,
  Idd,
  Territory,
} from './types';

const SITE = 'https://numlore.com';

function abs(path: string): string {
  return new URL(path, SITE).href;
}

function nameOf(territory: Territory, locale: CallingLocale): string {
  const value = locale === 'es' ? territory.nameEs : territory.nameSv;
  if (!value) throw new Error(`missing ${locale} name for ${territory.region}`);
  return value;
}

function joinList(locale: CallingLocale, items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  const conjunction = locale === 'es' ? 'y' : 'och';
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} ${conjunction} ${items[items.length - 1]}`;
}

function serviceLabel(entry: CallingCode, locale: CallingLocale): string {
  const global = entry.territories.find((territory) => territory.globalService);
  const spanish = (global?.nameEs ?? entry.service?.nameEs ?? '').replace('satelite', 'satélite');
  const swedish = global?.nameSv ?? entry.service?.nameSv ?? '';
  return locale === 'es' ? spanish : swedish;
}

function shortName(entry: CallingCode, locale: CallingLocale): string {
  const geos = geosOf(entry);
  if (geos.length === 1) return nameOf(geos[0], locale);
  if (geos.length === 2) return joinList(locale, geos.map((territory) => nameOf(territory, locale)));
  if (geos.length > 2) {
    const main = geos.find((territory) => territory.main) ?? geos[0];
    const extra = geos.length - 1;
    return locale === 'es'
      ? `${nameOf(main, locale)} y otros ${extra}`
      : `${nameOf(main, locale)} och ${extra} till`;
  }
  if (entry.code === '379') return locale === 'es' ? 'reservado' : 'reserverat';
  if (entry.code === '388') return locale === 'es' ? 'grupo de países' : 'grupp av länder';
  if (entry.code === '991') return locale === 'es' ? 'ensayo UIT' : 'ITU-prov';
  const label = serviceLabel(entry, locale);
  if (!label || label.length > 40) return locale === 'es' ? 'servicio UIT' : 'ITU-tjänst';
  return label;
}

function exampleOf(territory: Territory | undefined): DialExample | null {
  if (!territory) return null;
  return territory.fixed ?? territory.mobile ?? null;
}

interface HomeDial {
  code: string;
  exit: string;
  name: string;
  example: DialExample;
}

function homeDial(locale: CallingLocale): HomeDial {
  const code = locale === 'es' ? '34' : '46';
  const entry = getCode(code);
  const territory = entry ? mainTerritory(entry) : undefined;
  const example = exampleOf(territory);
  if (!entry || !territory || !example || territory.idd.kind !== 'digits') {
    throw new Error(`calling-code dataset is missing a fixed exit prefix for +${code}`);
  }
  return { code, exit: territory.idd.display, name: nameOf(territory, locale), example };
}

function dialOut(locale: CallingLocale, entry: CallingCode, example: DialExample): string {
  const home = homeDial(locale);
  return `${home.exit} ${entry.code} ${example.subscriber}`;
}

function international(entry: CallingCode, example: DialExample): string {
  return `+${entry.code} ${example.subscriber}`;
}

function lengthPhrase(lengths: number[], locale: CallingLocale): string | null {
  if (lengths.length === 0) return null;
  const min = Math.min(...lengths);
  const max = Math.max(...lengths);
  if (min === max) return locale === 'es' ? `${min} cifras` : `${min} siffror`;
  return locale === 'es' ? `entre ${min} y ${max} cifras` : `mellan ${min} och ${max} siffror`;
}

function zoneSentence(zones: string[], who: string, locale: CallingLocale): string | null {
  if (zones.length === 0) return null;
  if (zones.length === 1) {
    return locale === 'es'
      ? `El huso IANA de ${who} es ${zones[0]}.`
      : `IANA-tidszonen för ${who} är ${zones[0]}.`;
  }
  if (zones.length <= 4) {
    return locale === 'es'
      ? `Los husos IANA de ${who} son ${joinList('es', zones)}.`
      : `IANA-tidszonerna för ${who} är ${joinList('sv', zones)}.`;
  }
  const sample = zones.slice(0, 3);
  return locale === 'es'
    ? `${who} tiene ${zones.length} husos en zone.tab de la IANA, entre ellos ${joinList('es', sample)}.`
    : `${who} har ${zones.length} tidszoner i IANA:s zone.tab, bland andra ${joinList('sv', sample)}.`;
}

function iddSentence(idd: Idd, who: string, locale: CallingLocale): string {
  switch (idd.kind) {
    case 'digits':
      return locale === 'es'
        ? `Desde ${who} la salida internacional documentada es ${idd.display}.`
        : `Från ${who} är det dokumenterade utlandsprefixet ${idd.display}.`;
    case 'pause':
      return locale === 'es'
        ? `Desde ${who} se sale con ${idd.before}, una pausa y después ${idd.after}.`
        : `Från ${who} slår man ${idd.before}, väntar på ton och slår sedan ${idd.after}.`;
    case 'carrier':
      return locale === 'es'
        ? `Desde ${who} no hay un prefijo de salida único: depende de la operadora.`
        : `Från ${who} finns inget fast utlandsprefix: det beror på operatören.`;
    case 'none':
      return locale === 'es'
        ? `No hay un prefijo de salida publicado para ${who}.`
        : `Något publicerat utlandsprefix finns inte för ${who}.`;
    default: {
      const exhaustive: never = idd;
      return exhaustive;
    }
  }
}

function trunkName(trunk: string, locale: CallingLocale): string {
  if (trunk === '1') return locale === 'es' ? 'prefijo de larga distancia' : 'prefix för fjärrsamtal';
  return locale === 'es' ? 'prefijo nacional' : 'nationellt prefix';
}

function trunkSentenceClean(territory: Territory, example: DialExample, locale: CallingLocale): string {
  const who = nameOf(territory, locale);
  if (!territory.trunk) {
    return locale === 'es'
      ? `${who} no añade un prefijo nacional. Desde el extranjero se marcan las mismas cifras del número nacional (${example.subscriber}).`
      : `${who} har inget nationellt prefix. Från utlandet slår man samma siffror som i det nationella numret (${example.subscriber}).`;
  }
  const label = trunkName(territory.trunk, locale);
  const optional = example.trunkOptional || false;
  if (locale === 'es') {
    const optionalText = optional ? ' Dentro del país a veces se puede omitir.' : '';
    return `El ${label} de ${who} es ${territory.trunk} y no se marca desde el extranjero. Dentro del país el ejemplo es ${example.domestic}.${optionalText}`;
  }
  const optionalText = optional ? ' Inom landet kan det ibland utelämnas.' : '';
  const swedishLabel = territory.trunk === '1' ? 'prefixet för fjärrsamtal' : 'det nationella prefixet';
  return `I ${who} är ${swedishLabel} ${territory.trunk}, och det slås inte från utlandet. Inom landet är exemplet ${example.domestic}.${optionalText}`;
}

function noteSentences(entry: CallingCode, locale: CallingLocale): string[] {
  const notes = new Set(entry.ituNotes);
  const lines: string[] = [];
  const es = locale === 'es';
  if (notes.has('a')) {
    lines.push(es
      ? 'La nota a de la lista UIT (15 de diciembre de 2016) separa los usos: Ascensión se marca con +247, y Santa Elena y Tristán de Acuña con +290.'
      : 'ITU:s not a (15 december 2016) skiljer användningen åt: Ascension rings med +247, Sankta Helena och Tristan da Cunha med +290.');
  }
  if (notes.has('b')) {
    lines.push(es
      ? 'La nota b marca este indicativo como plan de numeración integrado: varios países comparten el mismo código.'
      : 'Not b markerar landsnumret som en integrerad nummerplan: flera länder delar samma kod.');
  }
  if (notes.has('c')) {
    lines.push(es
      ? 'La nota c dice que el +599 lo comparten Curazao y Bonaire, San Eustaquio y Saba.'
      : 'Not c säger att +599 delas av Curaçao och Bonaire, Sint Eustatius och Saba.');
  }
  if (notes.has('f')) {
    lines.push(es
      ? 'La nota f reserva el código para uso futuro. No lo marques como si ya identificara un país en servicio.'
      : 'Not f reserverar koden för framtida bruk. Slå den inte som om den redan pekade ut ett land i drift.');
  }
  if (notes.has('g')) {
    lines.push(es
      ? 'La nota g incluye el territorio antártico australiano y la isla Norfolk en este indicativo.'
      : 'Not g tar med Australiens antarktiska territorium och Norfolkön i det här landsnumret.');
  }
  if (notes.has('h')) {
    lines.push(es
      ? 'La nota h recuerda que el indicativo cubre Abu Dabi, Ajmán, Dubái, Fuyaira, Ras al-Jaima, Sharjah y Umm al-Qaywayn.'
      : 'Not h påminner om att landsnumret täcker Abu Dhabi, Ajman, Dubai, Fujairah, Ras al-Khaimah, Sharjah och Umm al-Qaywayn.');
  }
  if (notes.has('i')) {
    lines.push(es
      ? 'La nota i incluye la isla de Navidad y las islas Cocos (Keeling) junto a Australia.'
      : 'Not i tar med Julön och Kokosöarna (Keeling) tillsammans med Australien.');
  }
  if (notes.has('j')) {
    lines.push(es
      ? 'La nota j agrupa departamentos y territorios franceses del océano Índico. En la numeración publicada, Reunión y Mayotte comparten este indicativo.'
      : 'Not j samlar franska departement och territorier i Indiska oceanen. I den publicerade nummerplanen delar Réunion och Mayotte landsnumret.');
  }
  if (notes.has('k')) {
    lines.push(es
      ? 'La nota k asigna el código a la Oficina de Coordinación de Asuntos Humanitarios de la ONU (OCHA), para operaciones de socorro.'
      : 'Not k tilldelar koden till FN:s kontor för samordning av humanitära frågor (OCHA), för hjälpinsatser.');
  }
  if (notes.has('l')) {
    lines.push(es
      ? 'La nota l de la lista de 2016 dice que el +970 está reservado para la Autoridad Palestina. La numeración publicada, con todo, trae un plan para los Territorios Palestinos.'
      : 'Not l i 2016 års lista säger att +970 är reserverat för den palestinska myndigheten. Den publicerade nummerplanen har ändå ett format för de palestinska territorierna.');
  }
  if (notes.has('r')) {
    lines.push(es
      ? 'La nota r dice que la denominación no prejuzga posiciones sobre el estatus y sigue la resolución 1244 del Consejo de Seguridad y la opinión de la CIJ sobre la declaración de independencia de Kosovo.'
      : 'Not r säger att beteckningen inte tar ställning i statusfrågan och följer säkerhetsrådets resolution 1244 och ICJ:s yttrande om Kosovos självständighetsförklaring.');
  }
  if (notes.has('e') || notes.has('n') || notes.has('o') || notes.has('p') || notes.has('q')) {
    lines.push(es
      ? 'Bajo este indicativo la UIT asigna códigos de identificación de red. Esta página no enumera cada red: cambian y no son países.'
      : 'Under det här landsnumret tilldelar ITU nätidentifierare. Sidan räknar inte upp varje nät: de ändras och de är inte länder.');
  }
  return lines;
}

function wangiri(entry: CallingCode, locale: CallingLocale, who: string): string {
  const plus = `+${entry.code}`;
  if (locale === 'es') {
    if (entry.code === '979') {
      return `El ${plus} es un servicio internacional con recargo. Llamar puede costar mucho más que una llamada ordinaria. Si te llaman desde ${plus} y cuelgan, ¡no devuelvas la llamada!`;
    }
    if (entry.code === '808') {
      return `El ${plus} es un servicio de pago compartido. El precio no es el de una llamada nacional. Si cuelgan al primer tono, ¡no devuelvas la llamada!`;
    }
    if (entry.code === '800') {
      return `El ${plus} es el servicio de llamada gratuita internacional, pero una llamada perdida que muestra ${plus} no basta para marcar a ciegas. ¡No la devuelvas si no sabes quién llama!`;
    }
    return `Si una llamada muestra ${plus} y cuelga al primer tono, ¡no la devuelvas! Es el timo del wangiri: al marcar de vuelta pagas una llamada internacional. Que el prefijo sea de ${who} no convierte ese número en alguien conocido.`;
  }
  if (entry.code === '979') {
    return `${plus} är en internationell högtaxatjänst. Samtalet kan kosta mycket mer än ett vanligt utlandssamtal. Om någon ringer från ${plus} och lägger på, ring inte tillbaka.`;
  }
  if (entry.code === '808') {
    return `${plus} är en tjänst med delad kostnad. Priset är inte det för ett inrikessamtal. Lägger de på efter en signal, ring inte tillbaka.`;
  }
  if (entry.code === '800') {
    return `${plus} är den internationella frisamtalstjänsten, men ett missat samtal som visar ${plus} är inte skäl att slå tillbaka i blindo.`;
  }
  return `Om ett samtal visar ${plus} och bryts efter en signal, ring inte tillbaka. Det är wangiri, eller enringsbedrägeri: du betalar ett utlandssamtal när du ringer upp. Att landsnumret hör till ${who} gör inte numret till någon du känner.`;
}

function buildTitle(locale: CallingLocale, code: string, name: string): string {
  const brand = ' · Numlore';
  const full = locale === 'es'
    ? `Prefijo +${code} de ${name}${brand}`
    : `Landsnummer +${code}: ${name}${brand}`;
  if (full.length >= 30 && full.length <= 70) return full;
  if (full.length < 30) {
    const padded = locale === 'es'
      ? `Prefijo +${code} de ${name}, indicativo${brand}`
      : `Landsnummer +${code} för ${name}${brand}`;
    return padded.length <= 70 ? padded : full;
  }
  const head = locale === 'es' ? `Prefijo +${code} de ` : `Landsnummer +${code}: `;
  const budget = 70 - head.length - brand.length;
  const shown = `${name.slice(0, Math.max(8, budget - 1)).trimEnd().replace(/[,;:.\s]+$/u, '')}…`;
  return `${head}${shown}${brand}`;
}

function buildDescription(args: {
  locale: CallingLocale;
  entry: CallingCode;
  who: string;
  lead: string;
  dial: string | null;
  trunk: string | null;
  domestic: string | null;
  zone: string | null;
  homeExit: string;
}): string {
  const { locale, entry, lead, dial, trunk, domestic, zone, homeExit } = args;
  const plus = `+${entry.code}`;
  const bits = [lead];
  if (dial) {
    bits.push(locale === 'es' ? `Desde España: ${dial}.` : `Från Sverige: ${dial}.`);
  } else if ((locale === 'es' && entry.code === '34') || (locale === 'sv' && entry.code === '46')) {
    bits.push(locale === 'es'
      ? 'Dentro de España no se marca; desde fuera van el prefijo de salida, 34 y las 9 cifras.'
      : 'I Sverige slår du nollan; från utlandet faller den bort efter 46.');
  } else {
    bits.push(locale === 'es'
      ? `Desde España se sale con ${homeExit}; no hay ejemplo publicado para el ${plus}.`
      : `Från Sverige slår du ${homeExit}; inget exempel är publicerat för ${plus}.`);
  }
  if (trunk === '1') {
    bits.push(locale === 'es'
      ? 'El 1 de larga distancia no se marca desde el extranjero.'
      : 'Ettan för fjärrsamtal slås inte från utlandet.');
  } else if (trunk === '0') {
    bits.push(locale === 'es'
      ? 'El 0 inicial no se marca desde el extranjero.'
      : 'Den inledande nollan slås inte från utlandet.');
  } else if (trunk) {
    bits.push(locale === 'es'
      ? `El prefijo nacional ${trunk} no se marca desde el extranjero.`
      : `Det nationella prefixet ${trunk} slås inte från utlandet.`);
  } else if (dial) {
    bits.push(locale === 'es'
      ? 'No lleva prefijo nacional delante.'
      : 'Numret slås utan nationellt prefix.');
  }
  if (domestic) {
    bits.push(locale === 'es' ? `En el país se marca ${domestic}.` : `I landet slår man ${domestic}.`);
  }
  if (zone) bits.push(zone);
  let text = '';
  for (const bit of bits) {
    if (text.length >= 150) break;
    const next = text ? `${text} ${bit}` : bit;
    if (next.length <= 168) text = next;
  }
  if (text.length < 100) {
    const extra = locale === 'es'
      ? `Consulta el formato y el huso del +${entry.code}.`
      : `Se format och tidszon för +${entry.code}.`;
    const next = `${text} ${extra}`;
    if (next.length <= 170) text = next;
  }
  return text;
}

function alternatesFor(code?: string): { hreflang: string; href: string }[] {
  const es = abs(pathFor('es', code));
  const sv = abs(pathFor('sv', code));
  return [
    { hreflang: 'es-ES', href: es },
    { hreflang: 'sv-SE', href: sv },
    { hreflang: 'x-default', href: es },
  ];
}

function sourceParagraph(locale: CallingLocale): string {
  const sources = datasetSources();
  const snapshot = sources.libphonenumberCommit.slice(0, 7);
  if (locale === 'es') {
    return `Fuentes: lista de indicativos de país de la Recomendación UIT-T E.164, situación al 15 de diciembre de 2016. Nombres de territorios: Unicode CLDR 49 (español, sueco e inglés). Prefijo nacional, prefijo de salida y números de ejemplo: libphonenumber (instantánea ${snapshot}). Husos horarios: IANA zone.tab, un código ISO por fila. Códigos de país: ISO 3166-1 alfa-2 y alfa-3. Numlore, de Skadi Oy, no es un operador y no fija el precio de la llamada.`;
  }
  return `Källor: förteckning över tilldelade landskoder i rekommendation ITU-T E.164, läget den 15 december 2016. Territoriumnamn: Unicode CLDR 49 (spanska, svenska och engelska). Nationellt prefix, utlandsprefix och exempelnummer: libphonenumber (ögonblicksbild ${snapshot}). Tidszoner: IANA zone.tab, en ISO-kod per rad. Landskoder: ISO 3166-1 alfa-2 och alfa-3. Numlore, från Skadi Oy, är inte en operatör och sätter inget samtalspris.`;
}

function relatedLinks(entry: CallingCode, locale: CallingLocale): CallingLink[] {
  return relatedCodes(entry.code, 5).map((other) => ({
    href: pathFor(locale, other.code),
    anchor: locale === 'es'
      ? `Prefijo +${other.code}: ${shortName(other, locale)}`
      : `Landsnummer +${other.code}: ${shortName(other, locale)}`,
    detail: locale === 'es' ? `Zona UIT ${other.worldZone}` : `ITU-zon ${other.worldZone}`,
  }));
}

function isoSentence(territory: Territory, locale: CallingLocale): string | null {
  if (territory.globalService) return null;
  const who = nameOf(territory, locale);
  if (territory.isoAssigned && territory.iso2 && territory.iso3) {
    return locale === 'es'
      ? `El código ISO 3166-1 de ${who} es ${territory.iso2} / ${territory.iso3}.`
      : `ISO 3166-1-koden för ${who} är ${territory.iso2} / ${territory.iso3}.`;
  }
  return locale === 'es'
    ? `En la numeración publicada la región figura como ${territory.region}. ISO 3166-1 no le asigna un código alfa-3.`
    : `I den publicerade nummerplanen står regionen som ${territory.region}. ISO 3166-1 ger den inget alfa-3.`;
}

function neighborSentence(entry: CallingCode, locale: CallingLocale): string {
  const near = relatedCodes(entry.code, 2);
  const bits = near.map((other) => `+${other.code} (${shortName(other, locale).replace(/\.$/u, '')})`);
  const sameZone = near.length > 0 && near.every((other) => other.worldZone === entry.worldZone);
  if (locale === 'es') {
    return sameZone
      ? `En la zona UIT ${entry.worldZone}, los indicativos más próximos de esta lista son ${joinList('es', bits)}.`
      : `Los indicativos más próximos en esta lista son ${joinList('es', bits)}.`;
  }
  return sameZone
    ? `I ITU-zon ${entry.worldZone} är de närmaste landsnumren i listan ${joinList('sv', bits)}.`
    : `De närmaste landsnumren i den här listan är ${joinList('sv', bits)}.`;
}

export function buildCallingPage(locale: CallingLocale, code: string): CallingPageModel | undefined {
  const entry = getCode(code);
  if (!entry) return undefined;
  const home = homeDial(locale);
  const geos = geosOf(entry);
  const main = geos.find((territory) => territory.main) ?? geos[0];
  const example = exampleOf(main);
  const who = geos.length ? shortName(entry, locale) : (serviceLabel(entry, locale) || shortName(entry, locale));
  const plus = `+${entry.code}`;
  const isHomeCountry = (locale === 'es' && entry.code === '34') || (locale === 'sv' && entry.code === '46');

  let answer: string;
  if (entry.code === '379') {
    answer = locale === 'es'
      ? 'El prefijo +379 no está en servicio. La lista de la UIT del 15 de diciembre de 2016 lo anota a nombre de la Ciudad del Vaticano, y la nota f lo reserva para uso futuro. Para llamar a la Ciudad del Vaticano se usa el +39, el mismo indicativo que Italia.'
      : 'Landsnummer +379 är inte i bruk. ITU:s lista från den 15 december 2016 för det till Vatikanstaten, och not f reserverar det för framtida bruk. Vatikanstaten rings med +39, samma landsnummer som Italien.';
  } else if (geos.length === 0) {
    const label = serviceLabel(entry, locale) || who;
    answer = locale === 'es'
      ? `El prefijo ${plus} no es de un país. En la lista de la UIT del 15 de diciembre de 2016 corresponde a ${label}. No hay un número de ejemplo publicado, y no inventamos uno.`
      : `Landsnummer ${plus} tillhör inget land. I ITU:s lista från den 15 december 2016 avser det ${label}. Det finns inget publicerat exempelnummer, och vi hittar inte på ett.`;
  } else if (geos.length > 1) {
    answer = locale === 'es'
      ? `El prefijo ${plus} es compartido. Lo usan ${joinList('es', geos.map((territory) => nameOf(territory, 'es')))}.`
      : `Landsnummer ${plus} är delat. Det används av ${joinList('sv', geos.map((territory) => nameOf(territory, 'sv')))}.`;
  } else {
    answer = locale === 'es'
      ? `El prefijo ${plus} es de ${who}.`
      : `Landsnummer ${plus} är ${who}.`;
  }

  // A shared code with many territories makes a very long first sentence.
  // Keep the direct answer, and let the list section carry every name.
  if (geos.length > 4) {
    answer = locale === 'es'
      ? `El prefijo ${plus} es compartido: lo usan ${who}. La lista completa está más abajo.`
      : `Landsnummer ${plus} är delat: det används av ${who}. Hela listan står längre ner.`;
  }

  const sections: CallingSection[] = [];
  let fromReader = '';
  let formatParagraph = '';

  if (example && main && !isHomeCountry) {
    const dial = dialOut(locale, entry, example);
    fromReader = locale === 'es'
      ? `Desde España (prefijo de salida ${home.exit}) se marca ${dial}. En formato internacional es ${international(entry, example)}.`
      : `Från Sverige (utlandsprefix ${home.exit}) slår du ${dial}. I internationellt format är det ${international(entry, example)}.`;
    if (main.mobile && main.fixed && main.mobile.subscriber !== main.fixed.subscriber) {
      const mobileDial = dialOut(locale, entry, main.mobile);
      fromReader += locale === 'es'
        ? ` El ejemplo móvil es ${mobileDial}.`
        : ` Exemplet för mobil är ${mobileDial}.`;
    }
    sections.push({
      heading: locale === 'es' ? `Llamar a ${who} desde España` : `Ring ${who} från Sverige`,
      paragraphs: [fromReader, trunkSentenceClean(main, example, locale)],
    });
  } else if (isHomeCountry && example && main) {
    fromReader = locale === 'es'
      ? `Dentro de España no se marca el +34. El número nacional tiene 9 cifras e incluye el prefijo provincial, como 91 en Madrid o 93 en Barcelona. Esos números no son indicativos de país y no tienen página propia. Desde el extranjero se marca el prefijo de salida, luego 34, y las 9 cifras. Desde Suecia: ${dialOut('sv', entry, example)}.`
      : `I Sverige slår du inte +46. Ett riktnummer som 08 i Stockholm skrivs med nolla i landet och utan nolla efter landsnumret. Riktnumren får inga egna sidor här. Från utlandet slår man utlandsprefixet, sedan 46, och numret utan nollan. Från Spanien: ${dialOut('es', entry, example)}.`;
    sections.push({
      heading: locale === 'es' ? 'Llamar dentro de España y desde fuera' : 'Ringa inom Sverige och från utlandet',
      paragraphs: [fromReader],
    });
  } else if (!example) {
    fromReader = locale === 'es'
      ? `Desde España el prefijo de salida es ${home.exit}. Sin un número de ejemplo publicado, esta ficha no completa la marcación del ${plus}.`
      : `Från Sverige är utlandsprefixet ${home.exit}. Utan ett publicerat exempelnummer fyller den här sidan inte i resten av slaget till ${plus}.`;
    sections.push({
      heading: locale === 'es' ? 'Qué se puede marcar' : 'Vad som går att slå',
      paragraphs: [fromReader],
    });
  }

  if (main && example && !isHomeCountry) {
    const back = main.idd.kind === 'digits'
      ? (locale === 'es'
        ? `Para llamar a España desde ${nameOf(main, 'es')}: ${main.idd.display} ${home.code} ${home.example.subscriber}.`
        : `För att ringa Sverige från ${nameOf(main, 'sv')}: ${main.idd.display} ${home.code} ${home.example.subscriber}.`)
      : iddSentence(main.idd, nameOf(main, locale), locale);
    const lengths = lengthPhrase(example.lengths, locale);
    formatParagraph = locale === 'es'
      ? `El número de ejemplo de ${nameOf(main, 'es')} es ${example.raw}${lengths ? ` (${lengths})` : ''}. En el país se marca ${example.domestic}.`
      : `Exempelnumret för ${nameOf(main, 'sv')} är ${example.raw}${lengths ? ` (${lengths})` : ''}. I landet slår man ${example.domestic}.`;
    const paragraphs = [formatParagraph, back];
    const iso = isoSentence(main, locale);
    if (iso) paragraphs.push(iso);
    if (geos.length > 1) {
      const names = joinList(locale, geos.map((territory) => nameOf(territory, locale))).replace(/\.$/u, '');
      paragraphs.push(locale === 'es'
        ? `Comparten el ${plus}: ${names}.`
        : `De delar på ${plus}: ${names}.`);
    }
    sections.push({
      heading: locale === 'es' ? 'Formato del número' : 'Numrets format',
      paragraphs,
    });
  } else if (main && isHomeCountry) {
    const iso = isoSentence(main, locale);
    if (iso) sections.push({ heading: locale === 'es' ? 'Código ISO' : 'ISO-kod', paragraphs: [iso] });
  }

  const zoneOwner = main ? nameOf(main, locale) : who;
  const zone = main ? zoneSentence(main.timeZones, zoneOwner, locale) : null;
  if (zone) {
    sections.push({ heading: locale === 'es' ? 'Huso horario' : 'Tidszon', paragraphs: [zone] });
  } else if (main && main.timeZones.length === 0) {
    sections.push({
      heading: locale === 'es' ? 'Huso horario' : 'Tidszon',
      paragraphs: [locale === 'es'
        ? `La tabla IANA (zone.tab) no recoge un huso para el identificador ${main.region}, y no lo suponemos.`
        : `IANA:s zone.tab har ingen tidszon för identifieraren ${main.region}, och vi gissar ingen.`],
    });
  }

  const notes = noteSentences(entry, locale);
  if (notes.length > 0) {
    sections.push({ heading: locale === 'es' ? 'Notas de la lista UIT' : 'Noter i ITU-listan', paragraphs: notes });
  }

  if (entry.code === '44') {
    const deps = geos.filter((territory) => !territory.main).map((territory) => nameOf(territory, locale));
    if (deps.length > 0) {
      sections.push({
        heading: locale === 'es' ? 'Dependencias de la Corona' : 'Kronbesittningar',
        paragraphs: [locale === 'es'
          ? `La lista UIT de 2016 asigna el +44 al Reino Unido. ${joinList('es', deps)} usan el mismo indicativo en el plan británico.`
          : `ITU:s lista från 2016 tilldelar +44 till Storbritannien. ${joinList('sv', deps)} använder samma landsnummer i den brittiska nummerplanen.`],
      });
    }
  }

  const warning = wangiri(entry, locale, who);
  sections.push({
    heading: locale === 'es' ? 'Si te llaman y cuelgan' : 'Om någon ringer och lägger på',
    paragraphs: [warning],
  });

  sections.push({
    heading: locale === 'es' ? 'Indicativos próximos' : 'Närliggande landsnummer',
    paragraphs: [neighborSentence(entry, locale)],
  });

  sections.push({
    heading: locale === 'es' ? 'El número, en otra página' : 'Talet, på en annan sida',
    paragraphs: [locale === 'es'
      ? `El número ${entry.code}, como entrada del diccionario mnemotécnico, está en otra página y en inglés. No es la ficha de este prefijo.`
      : `Talet ${entry.code} som uppslag i den mnemoniska ordboken ligger på en annan sida, på engelska. Det är inte den här landsnummersidan.`],
  });

  const faqs: CallingFaq[] = [
    {
      question: locale === 'es' ? `¿De qué país es el prefijo ${plus}?` : `Vilket land har landsnummer ${plus}?`,
      answer,
    },
    {
      question: locale === 'es' ? `¿Cómo se marca el ${plus} desde España?` : `Hur slår jag ${plus} från Sverige?`,
      answer: fromReader,
    },
    {
      question: locale === 'es' ? `¿Devuelvo una llamada perdida del ${plus}?` : `Ska jag ringa tillbaka till ${plus}?`,
      answer: warning,
    },
  ];

  const descriptionLead = entry.code === '379'
    ? (locale === 'es' ? 'El prefijo +379 está reservado y no se marca.' : 'Landsnummer +379 är reserverat och slås inte.')
    : geos.length === 0
    ? (locale === 'es' ? `El prefijo ${plus} no es de un país.` : `Landsnummer ${plus} är inget land.`)
    : geos.length > 1
      ? (locale === 'es' ? `El prefijo ${plus} corresponde a ${who}.` : `Landsnummer ${plus} avser ${who}.`)
      : (locale === 'es' ? `El prefijo ${plus} es de ${who}.` : `Landsnummer ${plus} är ${who}.`);
  const compactDial = example && !isHomeCountry ? dialOut(locale, entry, example) : null;
  const description = buildDescription({
    locale,
    entry,
    who,
    lead: descriptionLead,
    dial: compactDial,
    trunk: main?.trunk ?? null,
    domestic: example?.domestic ?? null,
    zone,
    homeExit: home.exit,
  });

  const facts: { label: string; value: string }[] = [
    { label: locale === 'es' ? 'Indicativo' : 'Landsnummer', value: plus },
    { label: locale === 'es' ? 'Zona UIT' : 'ITU-zon', value: String(entry.worldZone) },
  ];
  if (geos.length > 0) {
    facts.push({
      label: locale === 'es' ? 'Territorios' : 'Områden',
      value: joinList(locale, geos.map((territory) => nameOf(territory, locale))),
    });
  } else if (serviceLabel(entry, locale)) {
    facts.push({ label: locale === 'es' ? 'Servicio UIT' : 'ITU-tjänst', value: serviceLabel(entry, locale) });
  }
  if (main?.iso2) {
    facts.push({
      label: 'ISO 3166-1',
      value: main.iso3 ? `${main.iso2} / ${main.iso3}` : main.iso2,
    });
  }
  if (main) {
    facts.push({
      label: locale === 'es' ? 'Prefijo nacional' : 'Nationellt prefix',
      value: main.trunk ?? (locale === 'es' ? 'ninguno' : 'inget'),
    });
    facts.push({
      label: locale === 'es' ? 'Salida internacional' : 'Utlandsprefix',
      value: main.idd.kind === 'digits' || main.idd.kind === 'pause'
        ? main.idd.display
        : main.idd.kind === 'carrier'
          ? (locale === 'es' ? 'según operadora' : 'enligt operatör')
          : (locale === 'es' ? 'no publicado' : 'inte publicerat'),
    });
  }
  if (example) {
    facts.push({
      label: locale === 'es' ? 'Ejemplo' : 'Exempel',
      value: `${example.domestic} · ${international(entry, example)}`,
    });
  }

  const bodyParts = [
    answer,
    ...facts.map((fact) => `${fact.label} ${fact.value}`),
    ...sections.flatMap((section) => [section.heading, ...section.paragraphs]),
    ...faqs.flatMap((faq) => [faq.question, faq.answer]),
  ];

  return {
    kind: 'detail',
    locale,
    code: entry.code,
    htmlLang: locale === 'es' ? 'es-ES' : 'sv-SE',
    title: buildTitle(locale, entry.code, who),
    description,
    h1: locale === 'es' ? `¿De qué país es el prefijo ${plus}?` : `Vilket land har landsnummer ${plus}?`,
    kicker: locale === 'es' ? `Indicativo E.164 · zona ${entry.worldZone}` : `E.164 · zon ${entry.worldZone}`,
    canonicalPath: pathFor(locale, entry.code),
    alternates: alternatesFor(entry.code),
    breadcrumbs: [
      { name: 'Numlore', path: '/' },
      { name: locale === 'es' ? 'Prefijos' : 'Landsnummer', path: pathFor(locale) },
      { name: plus, path: pathFor(locale, entry.code) },
    ],
    answer,
    facts,
    sections,
    faqs,
    related: relatedLinks(entry, locale),
    groups: [],
    numberHref: `/n/${entry.code}/`,
    numberLabel: locale === 'es' ? `El número ${entry.code} en el diccionario` : `Talet ${entry.code} i ordboken`,
    otherHref: pathFor(locale === 'es' ? 'sv' : 'es', entry.code),
    otherLabel: locale === 'es' ? 'På svenska' : 'En español',
    hubHref: pathFor(locale),
    hubLabel: locale === 'es' ? 'Todos los prefijos' : 'Alla landsnummer',
    sourcesHeading: locale === 'es' ? 'Fuentes' : 'Källor',
    sourcesParagraphs: [sourceParagraph(locale)],
    bodyText: bodyParts.join('\n'),
  };
}

function hubIntro(locale: CallingLocale): string {
  if (locale === 'es') {
    return 'Un prefijo internacional, el indicativo de país de la Recomendación UIT-T E.164, es el código que va detrás del prefijo de salida cuando llamas a otro país. Desde España ese prefijo de salida es 00: Portugal se marca 00 351, México 00 52 y el plan norteamericano 00 1. Esta lista reúne los indicativos asignados, con el territorio en español, el prefijo nacional cuando existe, un número de ejemplo de la numeración publicada y el huso de la IANA cuando zone.tab lo trae. No incluye los prefijos provinciales españoles ni los riktnummer suecos: esos van dentro del número nacional, detrás del indicativo de país. Si te llama un número desconocido con prefijo extranjero y cuelga al primer tono, ¡no devuelvas la llamada!';
  }
  return 'Ett landsnummer, landskoden i ITU-T E.164, är talet du slår efter utlandsprefixet när du ringer ett annat land. Från Sverige är utlandsprefixet 00: Portugal blir 00 351, Mexiko 00 52 och den nordamerikanska planen 00 1. Listan samlar de tilldelade landsnumren, med territoriet på svenska, det nationella prefixet när det finns, ett exempelnummer från den publicerade nummerplanen och IANA-tidszonen när zone.tab har en. Den tar inte med spanska provinsprefix eller svenska riktnummer: de ligger inuti abonnentnumret, efter landsnumret. Om ett okänt utländskt nummer ringer och lägger på efter en signal, ring inte tillbaka.';
}

export function buildHubPage(locale: CallingLocale): CallingPageModel {
  const groups = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    .map((zone) => {
      const codes = codesInZone(zone);
      return {
        heading: locale === 'es' ? `Zona UIT ${zone}` : `ITU-zon ${zone}`,
        links: codes.map((entry) => ({
          href: pathFor(locale, entry.code),
          anchor: `+${entry.code} ${shortName(entry, locale)}`,
          detail: '',
        })),
      };
    })
    .filter((group) => group.links.length > 0);

  const count = getAllCodes().length;
  const answer = hubIntro(locale);
  const faqs: CallingFaq[] = locale === 'es'
    ? [
        {
          question: '¿De qué país es un prefijo como +351?',
          answer: 'El +351 es Portugal. Cada indicativo de esta lista tiene su ficha: el país o los territorios, cómo marcarlo desde España con el 00, y el formato del número.',
        },
        {
          question: '¿El 91 o el 93 son prefijos de país?',
          answer: 'No. 91 y 93 son prefijos provinciales españoles y van dentro del número nacional, detrás del +34. Esta lista no les abre una página.',
        },
      ]
    : [
        {
          question: 'Vilket land har landsnummer +351?',
          answer: '+351 är Portugal. Varje landsnummer i listan har en egen sida: landet eller områdena, hur du slår det från Sverige med 00, och numrets format.',
        },
        {
          question: 'Är 08 ett landsnummer?',
          answer: 'Nej. 08 är riktnummer för Stockholm och slås inom Sverige. Efter +46 faller nollan bort. Riktnummer har inga egna sidor här.',
        },
      ];

  const description = locale === 'es'
    ? `Prefijos telefónicos internacionales (UIT-T E.164): de qué país es cada código y cómo marcarlo desde España con el 00. ${count} indicativos, con formato y huso.`
    : `Internationella landsnummer (ITU-T E.164): vilket land varje kod avser och hur du slår den från Sverige med 00. ${count} landsnummer, med format och tidszon.`;

  return {
    kind: 'hub',
    locale,
    code: null,
    htmlLang: locale === 'es' ? 'es-ES' : 'sv-SE',
    title: locale === 'es'
      ? 'Prefijos telefónicos internacionales · Numlore'
      : 'Internationella landsnummer · Numlore',
    description,
    h1: locale === 'es' ? '¿De qué país es el prefijo?' : 'Vilket land har landsnumret?',
    kicker: locale === 'es' ? `E.164 · ${count} indicativos` : `E.164 · ${count} landsnummer`,
    canonicalPath: pathFor(locale),
    alternates: alternatesFor(),
    breadcrumbs: [
      { name: 'Numlore', path: '/' },
      { name: locale === 'es' ? 'Prefijos' : 'Landsnummer', path: pathFor(locale) },
    ],
    answer,
    facts: [],
    sections: [],
    faqs,
    related: [],
    groups,
    numberHref: null,
    numberLabel: null,
    otherHref: pathFor(locale === 'es' ? 'sv' : 'es'),
    otherLabel: locale === 'es' ? 'På svenska' : 'En español',
    hubHref: pathFor(locale),
    hubLabel: locale === 'es' ? 'Prefijos' : 'Landsnummer',
    sourcesHeading: locale === 'es' ? 'Fuentes' : 'Källor',
    sourcesParagraphs: [sourceParagraph(locale)],
    bodyText: [answer, ...faqs.flatMap((faq) => [faq.question, faq.answer]), ...groups.flatMap((group) => group.links.map((link) => link.anchor))].join('\n'),
  };
}

export function allCallingModels(): CallingPageModel[] {
  const pages = [buildHubPage('es'), buildHubPage('sv')];
  for (const entry of getAllCodes()) {
    const es = buildCallingPage('es', entry.code);
    const sv = buildCallingPage('sv', entry.code);
    if (!es || !sv) throw new Error(`missing page for +${entry.code}`);
    pages.push(es, sv);
  }
  return pages;
}
