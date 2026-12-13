# World History Atlas

Static site, no build step. One page: a world atlas from 3000 BC to today, about 1,200 regions with sourced histories.

Run locally: `python3 -m http.server 8765` in this folder, then open http://localhost:8765.

Live at https://borders.samarsault.com, served by GitHub Pages from the `main` branch (the `CNAME` file sets the domain).

Boundary data: Natural Earth (public domain) and geoBoundaries (CC BY 4.0). Histories and quoted passages: Wikipedia (CC BY-SA 4.0), linked per entry.

Cross-checks: each entry is compared with two open map datasets, and the result is stored in `info.json` (field `m`). No geometry from either dataset is redistributed here; only the name each shows for a region and period.

- Cliopatria, Seshat Global History Databank, CC BY 4.0: https://github.com/Seshat-Global-History-Databank/cliopatria
- historical-basemaps by A. Ourednik, GPL-3.0: https://github.com/aourednik/historical-basemaps

## Layout

The world page is map-first: the map fills the window and everything else floats over it.

- Search (top left) finds regions and states; picking a state jumps to its era.
- Side panel: `☰` or the tab on its edge hides it.
- Timeline: the round arrow button shrinks it to year and Play.
- Eye button or the `H` key hides every control.
- The address bar keeps year and selected region (`#y=1650&r=Goa`), so links can be shared.

## Data and citations

- `geo.json`: region outlines and each region's dated list of rulers.
- `info.json`: per region, notes, source pages, and for every entry the quoted passage it rests on.
- `citations.html` / `citations.csv`: the full list of citations.
- `events.json`: era summaries and turning points with their citations.

The checking work (inputs, per-slice outputs, cached source pages, change log, audit sample) is kept outside this repository.

## Data store

Everything the site loads is generated from one SQLite file, `data/atlas.db` (schema with comments in `tools/schema.sql`).
It holds each region, each "from this year, this state" entry with its source and verbatim quote, what the two map
datasets show for that entry, the name matches used to compare them, the graded conclusion, the log of corrections,
and the map shapes.

```
node tools/export.js           # rewrite geo.json, info.json, info/<id>.json, events.json from the database
node tools/export.js --check   # confirm the files on disk still match the database
sqlite3 data/atlas.db "SELECT region, year, state, cliopatria_shows FROM entry_full WHERE grade = 'contradicted-by-maps'"
```

Needs Node 22.5 or newer (built-in `node:sqlite`); no packages to install. Edit the database, then export; do not edit
the JSON files by hand.

## Map shapes

`geo.json` is a topology: each border line is stored once and shared by the regions on both sides, so neighbouring
regions cannot leave a gap or overlap. Coordinates are integers on a 0.01 degree grid (`degrees = (value + offset) / scale`),
and each line is stored as a start point followed by steps. Citations are not part of the first download: the page
fetches `info/<id>.json` when a region is opened.
