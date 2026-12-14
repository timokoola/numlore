#!/usr/bin/env python3
"""Build data/calling-codes/e164.json from the vendored source extracts.

Reads:
  data/calling-codes/_sources/PhoneNumberMetadata.xml
  data/calling-codes/_sources/itu-e164-2016-en.txt
  data/calling-codes/_sources/itu-e164-2016-es.txt
  data/calling-codes/_sources/territories-{en,es,sv}.json
  data/calling-codes/_sources/zone1970.tab
  data/calling-codes/_sources/iso3166-1.json

The XML and the ITU text are snapshots. See data/calling-codes/SOURCES.md.
Nothing in this script invents a calling code, a trunk prefix, an example
number, a country name, or a time zone: each field is copied or formatted
from those files. Swedish names of global services are translations of the
ITU English/Spanish designations and are tagged nameSvSource.
"""

from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data" / "calling-codes" / "_sources"
OUT = ROOT / "data" / "calling-codes" / "e164.json"

# Translations of the ITU-T E.164 (15 Dec 2016) service designations.
# Country and territory names are never taken from this table.
SV_ITU_NAME = {
    "379": "Vatikanstaten (reserverat)",
    "388": "Grupp av länder, delat landsnummer",
    "800": "Internationell frisamtalstjänst",
    "808": "Internationell tjänst med delad kostnad (ISCS)",
    "870": "Inmarsat SNAC",
    "878": "Universell personlig teletjänst (UPT)",
    "881": "Globalt mobilt satellitsystem (GMSS), delat landsnummer",
    "882": "Internationella nät, delat landsnummer",
    "883": "Internationella nät, delat landsnummer",
    "888": "Telekommunikation för katastrofhjälp (TDR)",
    "979": "Internationell högtaxatjänst (IPRS)",
    "991": "Prov av en föreslagen ny internationell teletjänst, delat landsnummer",
}

SKIP_NAME_RE = re.compile(
    r"^(Spare code|Indicativo de reserva|Reserved|Reservado)\b",
    re.IGNORECASE,
)

NOTE_LETTERS = set("abcdefghijklmnopqr")


def cldr_territories(lang: str) -> dict[str, str]:
    data = json.loads((SRC / f"territories-{lang}.json").read_text(encoding="utf-8"))
    main = data["main"]
    loc = next(iter(main.values()))
    raw = loc["localeDisplayNames"]["territories"]
    return {k: v for k, v in raw.items() if re.fullmatch(r"[A-Z]{2}", k)}


def load_iso() -> dict[str, str]:
    rows = json.loads((SRC / "iso3166-1.json").read_text(encoding="utf-8"))
    return {row["alpha-2"]: row["alpha-3"] for row in rows}


def load_zones() -> dict[str, list[str]]:
    # zone.tab, not zone1970.tab. zone1970 names the most populous city among
    # every country that has shared civil time since 1970, so Sweden would
    # be labelled Europe/Berlin. zone.tab keeps one ISO code per row and the
    # zone whose principal location is in that country (Europe/Stockholm).
    zones: dict[str, list[str]] = defaultdict(list)
    for line in (SRC / "zone.tab").read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        code, tz = parts[0], parts[2]
        if tz not in zones[code]:
            zones[code].append(tz)
    return zones


def parse_itu(path: Path, header_start: str, alpha_marker: str) -> list[dict]:
    text = path.read_text(encoding="utf-8")
    start = text.find(header_start)
    end = text.find(alpha_marker, start + 80)
    if start < 0 or end < 0:
        raise SystemExit(f"ITU table bounds not found in {path}")
    section = text[start:end]
    section = section.replace(
        "correspondence \nservice, shared code",
        "correspondence service, shared code",
    )
    section = section.replace(
        "pública \nde telecomunicaciones, indicativo compartido",
        "pública de telecomunicaciones, indicativo compartido",
    )
    rows = []
    for line in section.splitlines():
        s = line.strip()
        m = re.match(r"^(\d+)\s+(.+)$", s)
        if not m:
            continue
        code, rest = m.group(1), re.sub(r"\s+", " ", m.group(2)).strip()
        if code == "0":
            continue
        name, notes = split_name_notes(rest)
        # +970 is "Reserved" in the 2016 list, with note l (Palestinian Authority).
        # Other reserved/spare rows have no numbering plan and are not pages.
        if notes == ["l"] and re.match(r"^(Reserved|Reservado)$", name, re.IGNORECASE):
            status = "reserved"
        elif SKIP_NAME_RE.match(name):
            continue
        else:
            status = "assigned"
        rows.append({"code": code, "name": name, "notes": notes, "status": status})
    return rows


def split_name_notes(rest: str) -> tuple[str, list[str]]:
    # Note letters are single tokens at the end (" b", " p, q"). A greedy
    # capture keeps only the last letter, so peel them off one at a time.
    name = rest.strip()
    notes: list[str] = []
    while True:
        matched = re.match(r"^(.*\S)\s+([a-z])$", name)
        if not matched or matched.group(2) not in NOTE_LETTERS:
            break
        notes.append(matched.group(2))
        name = matched.group(1).strip(" ,")
    notes.reverse()
    name = name.replace("*", "").strip()
    return name, notes


def strip_xml_text(s: str) -> str:
    s = re.sub(r"<!--.*?-->", "", s, flags=re.DOTALL)
    s = re.sub(r"\s+", "", s)
    return s


def apply_format(example: str, pattern: str, fmt: str) -> str | None:
    try:
        matched = re.fullmatch(pattern, example)
    except re.error:
        return None
    if not matched:
        return None
    out = fmt
    for i, group in enumerate(matched.groups(), 1):
        out = out.replace(f"${i}", group or "")
    if "$" in out:
        return None
    return out


def parse_lengths(raw: str | None) -> list[int]:
    if not raw:
        return []
    found: list[int] = []
    for part in raw.split(","):
        part = part.strip()
        range_m = re.fullmatch(r"\[(\d+)-(\d+)\]", part)
        if range_m:
            a, b = int(range_m.group(1)), int(range_m.group(2))
            if 0 < b - a <= 12:
                found.extend(range(a, b + 1))
            else:
                found.extend([a, b])
        elif part.isdigit():
            found.append(int(part))
    # Preserve order, drop duplicates.
    seen: list[int] = []
    for n in found:
        if n not in seen:
            seen.append(n)
    return seen


def number_formats(territory_xml: str) -> list[dict]:
    block_m = re.search(r"<availableFormats[\s\S]*?</availableFormats>", territory_xml)
    if not block_m:
        return []
    formats = []
    for m in re.finditer(r"<numberFormat([^>]*)>([\s\S]*?)</numberFormat>", block_m.group(0)):
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        body = m.group(2)
        pattern = attrs.get("pattern")
        if not pattern:
            continue
        fmt_m = re.search(r"<format>([\s\S]*?)</format>", body)
        intl_m = re.search(r"<intlFormat>([\s\S]*?)</intlFormat>", body)
        leads = [strip_xml_text(x) for x in re.findall(r"<leadingDigits>([\s\S]*?)</leadingDigits>", body)]
        formats.append(
            {
                "pattern": pattern,
                "format": fmt_m.group(1).strip() if fmt_m else None,
                "intl": intl_m.group(1).strip() if intl_m else None,
                "leading": [x for x in leads if x],
                "rule": attrs.get("nationalPrefixFormattingRule"),
                "trunkOptional": attrs.get("nationalPrefixOptionalWhenFormatting") == "true",
            }
        )
    return formats


def pick_format(example: str, formats: list[dict]) -> dict | None:
    best = None
    best_len = -1
    for fmt in formats:
        if fmt["intl"] == "NA" or not fmt["format"]:
            continue
        if apply_format(example, fmt["pattern"], fmt["format"]) is None:
            continue
        lead_len = 0
        if fmt["leading"]:
            matched = False
            for lead in fmt["leading"]:
                try:
                    if re.match(lead, example):
                        matched = True
                        lead_len = max(lead_len, len(lead))
                except re.error:
                    continue
            if not matched:
                continue
        if lead_len >= best_len:
            best = fmt
            best_len = lead_len
    return best


def example_block(territory_xml: str, tag: str) -> str | None:
    m = re.search(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", territory_xml)
    return m.group(1) if m else None


def build_example(block: str | None, formats: list[dict], trunk: str | None) -> dict | None:
    if not block:
        return None
    ex = re.search(r"<exampleNumber>([^<]+)</exampleNumber>", block)
    if not ex:
        return None
    raw = ex.group(1).strip()
    lengths_m = re.search(r'<possibleLengths[^>]*\bnational="([^"]+)"', block)
    lengths = parse_lengths(lengths_m.group(1) if lengths_m else None)
    fmt = pick_format(raw, formats)
    subscriber = raw
    trunk_optional = False
    if fmt:
        rendered = apply_format(raw, fmt["pattern"], fmt["intl"] if fmt["intl"] and fmt["intl"] != "NA" else fmt["format"])
        national = apply_format(raw, fmt["pattern"], fmt["format"])
        if rendered:
            subscriber = rendered
        elif national:
            subscriber = national
        trunk_optional = fmt["trunkOptional"]
        rule = fmt["rule"] or ""
    else:
        national = raw
        rule = ""
    national = national or raw
    if trunk and "$NP" in rule and "$FG" in rule:
        domestic = rule.replace("$NP", trunk).replace("$FG", national)
    elif trunk and not trunk_optional:
        domestic = f"{trunk} {national}".strip()
    else:
        domestic = national
    return {
        "raw": raw,
        "national": national,
        "subscriber": subscriber,
        "domestic": domestic,
        "lengths": lengths,
        "trunkOptional": trunk_optional,
    }


def idd_info(attrs: dict[str, str]) -> dict:
    pref = attrs.get("preferredInternationalPrefix") or ""
    raw = attrs.get("internationalPrefix") or ""
    if re.fullmatch(r"\d+", pref):
        return {"kind": "digits", "display": pref}
    if re.fullmatch(r"\d+~\d+", pref):
        before, after = pref.split("~")
        return {"kind": "pause", "display": pref, "before": before, "after": after}
    if re.fullmatch(r"\d+", raw):
        return {"kind": "digits", "display": raw}
    if raw:
        return {"kind": "carrier", "display": None}
    return {"kind": "none", "display": None}


def opening_attrs(territory_xml: str) -> dict[str, str]:
    m = re.match(r"<territory\b([^>]*)>", territory_xml)
    if not m:
        return {}
    return dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))


def main() -> None:
    names = {lang: cldr_territories(lang) for lang in ("en", "es", "sv")}
    iso3 = load_iso()
    zones = load_zones()
    itu_en = parse_itu(
        SRC / "itu-e164-2016-en.txt",
        "Country code Country, Geographical area or Global service Note \n0 Reserved",
        "alphabetical order",
    )
    itu_es = parse_itu(
        SRC / "itu-e164-2016-es.txt",
        "Indicativo de país País, Zona geográfica o Servicio mundial Nota \n0 Reservado",
        "orden alfabético",
    )
    if len(itu_en) != len(itu_es):
        raise SystemExit(f"ITU row mismatch en={len(itu_en)} es={len(itu_es)}")

    by_code_en: dict[str, list[dict]] = defaultdict(list)
    by_code_es: dict[str, list[dict]] = defaultdict(list)
    for row in itu_en:
        by_code_en[row["code"]].append(row)
    for row in itu_es:
        by_code_es[row["code"]].append(row)
    if set(by_code_en) != set(by_code_es):
        raise SystemExit(f"ITU code set mismatch {set(by_code_en) ^ set(by_code_es)}")

    xml = (SRC / "PhoneNumberMetadata.xml").read_text(encoding="utf-8")
    territories_xml = re.findall(r"<territory\b[\s\S]*?</territory>", xml)
    lib_by_code: dict[str, list[dict]] = defaultdict(list)
    for block in territories_xml:
        attrs = opening_attrs(block)
        region = attrs.get("id")
        code = attrs.get("countryCode")
        if not region or not code:
            continue
        formats = number_formats(block)
        trunk = attrs.get("nationalPrefix")
        trunk = trunk if trunk and re.fullmatch(r"\d+", trunk) else None
        if region == "001":
            entry = {
                "region": "001",
                "globalService": True,
                "main": False,
                "trunk": trunk,
                "idd": idd_info(attrs),
                "fixed": None,
                "mobile": None,
                "timeZones": [],
                "iso2": None,
                "iso3": None,
                "isoAssigned": False,
                "nameEn": None,
                "nameEs": None,
                "nameSv": None,
                "nameSource": "itu",
            }
        else:
            assigned = region in iso3
            entry = {
                "region": region,
                "globalService": False,
                "main": attrs.get("mainCountryForCode") == "true",
                "trunk": trunk,
                "idd": idd_info(attrs),
                "fixed": build_example(example_block(block, "fixedLine"), formats, trunk),
                "mobile": build_example(example_block(block, "mobile"), formats, trunk),
                "timeZones": zones.get(region, []),
                "iso2": region if re.fullmatch(r"[A-Z]{2}", region) else None,
                "iso3": iso3.get(region),
                "isoAssigned": assigned,
                "nameEn": names["en"].get(region),
                "nameEs": names["es"].get(region),
                "nameSv": names["sv"].get(region),
                "nameSource": "cldr" if region in names["en"] else "missing",
            }
            if entry["nameEn"] is None or entry["nameEs"] is None or entry["nameSv"] is None:
                raise SystemExit(f"CLDR name missing for region {region}")
        lib_by_code[code].append(entry)

    codes = sorted(set(by_code_en) | set(lib_by_code), key=lambda c: (int(c), c))
    compiled = []
    for code in codes:
        en_rows = by_code_en.get(code, [])
        es_rows = by_code_es.get(code, [])
        notes: list[str] = []
        for row in en_rows:
            for note in row["notes"]:
                if note not in notes:
                    notes.append(note)
        statuses = {row["status"] for row in en_rows}
        if "assigned" in statuses:
            itu_status = "assigned"
        elif "reserved" in statuses:
            itu_status = "reserved"
        elif code in lib_by_code:
            itu_status = "lib-only"
        else:
            continue
        territories = lib_by_code.get(code, [])
        # Global-service pseudo territory picks up the ITU designation.
        if len(territories) == 1 and territories[0]["globalService"]:
            territories[0]["nameEn"] = en_rows[0]["name"] if en_rows else SV_ITU_NAME.get(code)
            territories[0]["nameEs"] = es_rows[0]["name"] if es_rows else None
            territories[0]["nameSv"] = SV_ITU_NAME.get(code)
            territories[0]["nameSource"] = "itu-designation"
        service = None
        if not territories:
            service = {
                "nameEn": en_rows[0]["name"] if en_rows else None,
                "nameEs": es_rows[0]["name"] if es_rows else None,
                "nameSv": SV_ITU_NAME.get(code),
                "nameSvSource": "translation-of-itu-e164-2016",
            }
        compiled.append(
            {
                "code": code,
                "worldZone": int(code[0]),
                "ituStatus": itu_status,
                "ituNotes": notes,
                "ituNamesEn": [row["name"] for row in en_rows],
                "ituNamesEs": [row["name"] for row in es_rows],
                "territories": territories,
                "service": service,
            }
        )

    # One main territory where libphonenumber marks one; otherwise the first.
    for entry in compiled:
        geos = [t for t in entry["territories"] if not t["globalService"]]
        if geos and not any(t["main"] for t in geos):
            geos[0]["main"] = True

    payload = {
        "codeCount": len(compiled),
        "territoryCount": sum(len(c["territories"]) for c in compiled),
        "sources": {
            "itu": "Recommendation ITU-T E.164 assigned country codes, position on 15 December 2016 (Annex to ITU Operational Bulletin No. 1114).",
            "ituEs": "Lista de indicativos de país de la Recomendación UIT-T E.164 asignados, situación al 15 de diciembre de 2016.",
            "libphonenumberCommit": "733ac30050cc1486ad73f7e30ec51edd3bd1e8c3",
            "cldr": "Unicode CLDR 49 territory names (es, sv, en).",
            "tz": "IANA tzdb zone.tab (one ISO code per row).",
            "iso": "ISO 3166-1 alpha-2 and alpha-3.",
            "retrieved": "2026-12-14",
        },
        "codes": compiled,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT} codes={payload['codeCount']} territories={payload['territoryCount']}")

    # Spot-check dial strings for the countries the pages will lean on.
    wanted = {"34", "351", "46", "44", "1", "39", "33", "49", "52", "55", "7", "81", "61", "86", "91", "379", "970", "800", "979"}
    by = {c["code"]: c for c in compiled}
    for code in sorted(wanted, key=int):
        entry = by[code]
        main_t = next((t for t in entry["territories"] if t.get("main")), None)
        if main_t is None and entry["territories"]:
            main_t = entry["territories"][0]
        names_es = [t.get("nameEs") for t in entry["territories"]]
        ex = None
        if main_t:
            ex = main_t.get("fixed") or main_t.get("mobile")
        subscriber = ex["subscriber"] if ex else None
        print(
            f"+{code} status={entry['ituStatus']} notes={entry['ituNotes']} "
            f"n={len(entry['territories'])} es={names_es[:4]} "
            f"trunk={None if not main_t else main_t['trunk']} idd={None if not main_t else main_t['idd']} "
            f"sub={subscriber} dom={None if not ex else ex['domestic']} "
            f"len={None if not ex else ex['lengths']} tz={None if not main_t else main_t['timeZones'][:4]}"
        )


if __name__ == "__main__":
    sys.exit(main())
