# Calling-code sources

`e164.json` is built by `scripts/calling-codes/compile.py` from the snapshots in `_sources/`. The site does not fetch these at build time. Nothing in the dataset is typed in by hand: codes, names, trunk prefixes, exit prefixes, example numbers and time zones are copied or formatted from the files below.

Retrieved 14 December 2026.

| Snapshot | Source |
| --- | --- |
| `itu-e164-2016-en.txt`, `itu-e164-2016-es.txt` | Text of *List of Recommendation ITU-T E.164 assigned country codes* (position on 15 December 2016), Annex to ITU Operational Bulletin No. 1114. English PDF `T-SP-E.164D-2016-PDF-E`, Spanish PDF `T-SP-E.164D-2016-PDF-S`, both from `https://www.itu.int/dms_pub/itu-t/opb/sp/`. Spare codes are not pages. `+970` is kept because the list marks it reserved (note l) and libphonenumber publishes a numbering plan. |
| `PhoneNumberMetadata.xml` | Google libphonenumber `resources/PhoneNumberMetadata.xml` at commit `733ac30050cc1486ad73f7e30ec51edd3bd1e8c3`. Trunk prefix, international prefix and example numbers. |
| `territories-en.json`, `territories-es.json`, `territories-sv.json` | Unicode CLDR 49 territory names (`cldr-localenames-full` 49.0.0). |
| `iso3166-1.json` | ISO 3166-1 alpha-2 and alpha-3. A region code that is absent from this table is not presented as an assigned alpha-3. |
| `zone.tab` | IANA time zone database, `zone.tab` (one ISO code per row). `zone1970.tab` is intentionally not vendored: it names the most populous city among countries that have shared civil time since 1970, which would label Sweden as `Europe/Berlin`. |

Swedish names of global services (for example “internationell frisamtalstjänst” for +800) are translations of the ITU English and Spanish designations. They are tagged in the compiler and are not CLDR country names. Country and territory names are CLDR only.

Regenerate with `python3 scripts/calling-codes/compile.py` after replacing the snapshots.
