-- World History Atlas: the store everything on the site is generated from.
-- One row per fact, each pointing at the evidence it rests on.

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- A fixed piece of land whose ruler changes over time.
CREATE TABLE region (
  id INTEGER PRIMARY KEY,          -- position in geo.json, starting at 0
  name TEXT NOT NULL UNIQUE,
  note TEXT,                       -- what the region covers and how its dates were chosen
  label_lon REAL, label_lat REAL,
  km2 REAL
);

CREATE TABLE source (id INTEGER PRIMARY KEY, url TEXT NOT NULL UNIQUE);

-- "From this year, this region belonged to this state." Lasts until the region's next entry.
CREATE TABLE entry (
  id INTEGER PRIMARY KEY,
  region_id INTEGER NOT NULL REFERENCES region(id),
  seq INTEGER NOT NULL,            -- order within the region
  year INTEGER NOT NULL,           -- negative = BCE
  year_to INTEGER,                 -- year of the next entry; NULL for the last one
  state TEXT NOT NULL,             -- '' = no state on record
  status TEXT NOT NULL CHECK (status IN ('cited','approx','unverified','none')),
                                   -- cited: quote gives the year; approx: quote supports the state, year approximate;
                                   -- unverified: no supporting passage found; none: no state claimed, nothing to cite
  source_id INTEGER REFERENCES source(id),
  quote TEXT,                      -- verbatim passage from the source
  UNIQUE (region_id, seq)
);
CREATE INDEX entry_state ON entry(state);
CREATE INDEX entry_year ON entry(year);

CREATE TABLE dataset (id TEXT PRIMARY KEY, name TEXT NOT NULL, licence TEXT, url TEXT);

-- What one map dataset says about one entry.
CREATE TABLE map_check (
  entry_id INTEGER NOT NULL REFERENCES entry(id),
  dataset_id TEXT NOT NULL REFERENCES dataset(id),
  verdict TEXT NOT NULL,           -- agree, partly, mixed, weak-conflict, conflict, uninformative, source-empty, no-coverage
  agree_pct REAL, conflict_pct REAL,  -- share of the region's sample points
  shown_code INTEGER NOT NULL,     -- what the site shows: 1 agrees, 2 differs, 0 nothing comparable
  shown_name TEXT NOT NULL,
  PRIMARY KEY (entry_id, dataset_id)
);

-- The states that dataset actually draws over the region in those years.
CREATE TABLE map_seen (
  entry_id INTEGER NOT NULL REFERENCES entry(id),
  dataset_id TEXT NOT NULL REFERENCES dataset(id),
  name TEXT NOT NULL,
  share_pct REAL NOT NULL,
  relation TEXT                    -- how that name relates to the atlas's state: same, part, different, generic, unsure
);
CREATE INDEX map_seen_entry ON map_seen(entry_id);

-- Whether two state names mean the same thing. Judged once, reused everywhere.
CREATE TABLE name_match (a TEXT NOT NULL, b TEXT NOT NULL, relation TEXT NOT NULL, PRIMARY KEY (a, b));

-- The graded conclusion for each entry, from its citation and both map checks.
CREATE TABLE conclusion (entry_id INTEGER PRIMARY KEY REFERENCES entry(id), grade TEXT NOT NULL);

-- Every correction made to the original draft, with the reason.
CREATE TABLE change (
  id INTEGER PRIMARY KEY, region TEXT NOT NULL,
  was_year INTEGER, was_state TEXT, now_year INTEGER, now_state TEXT, reason TEXT
);

CREATE TABLE era (seq INTEGER PRIMARY KEY, year INTEGER NOT NULL, body TEXT NOT NULL);  -- body: the era as JSON

-- Map shapes. A border line (arc) is stored once and shared by the regions on both sides.
CREATE TABLE arc (id INTEGER PRIMARY KEY, points TEXT NOT NULL);  -- JSON: x0,y0 then steps; degrees = (value + offset) / scale
CREATE TABLE ring (
  region_id INTEGER,               -- NULL = land that belongs to no region
  ring_no INTEGER NOT NULL, seq INTEGER NOT NULL,
  arc_id INTEGER NOT NULL REFERENCES arc(id),
  reversed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX ring_region ON ring(region_id, ring_no, seq);
CREATE INDEX ring_arc ON ring(arc_id);

CREATE VIEW entry_full AS
SELECT e.id, r.name AS region, e.year, e.year_to, e.state, e.status, s.url AS source, e.quote, c.grade,
       cl.verdict AS cliopatria, cl.shown_name AS cliopatria_shows, bm.verdict AS basemaps, bm.shown_name AS basemaps_shows
FROM entry e JOIN region r ON r.id = e.region_id
LEFT JOIN source s ON s.id = e.source_id
LEFT JOIN conclusion c ON c.entry_id = e.id
LEFT JOIN map_check cl ON cl.entry_id = e.id AND cl.dataset_id = 'cliopatria'
LEFT JOIN map_check bm ON bm.entry_id = e.id AND bm.dataset_id = 'basemaps';

-- Borders between two different states in a given year are the arcs whose two regions disagree; see README.
CREATE VIEW arc_regions AS
SELECT arc_id, MIN(region_id) AS region_a, MAX(region_id) AS region_b, COUNT(*) AS sides FROM ring GROUP BY arc_id;
