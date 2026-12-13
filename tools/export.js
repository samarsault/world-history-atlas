// Generates everything the site loads from data/atlas.db:
//   geo.json (shapes and timelines), info.json (all citations, used by the citations page),
//   info/<region id>.json (one region's citations, fetched when it is clicked), events.json.
// Usage: node tools/export.js [--check]     --check compares with the files on disk instead of writing
const fs=require('fs'),path=require('path'),{DatabaseSync}=require('node:sqlite');
const site=path.resolve(__dirname,'..'),check=process.argv.includes('--check');
const db=new DatabaseSync(path.join(site,'data/atlas.db'),{readOnly:true});
const meta=Object.fromEntries(db.prepare('SELECT key,value FROM meta').all().map(r=>[r.key,r.value]));
const all=(sql,...a)=>db.prepare(sql).all(...a);
const arcs=all('SELECT points FROM arc ORDER BY id').map(r=>JSON.parse(r.points));
const ringsBy=new Map();all('SELECT region_id,ring_no,arc_id,reversed FROM ring ORDER BY region_id,ring_no,seq').forEach(r=>{const k=r.region_id===null?-1:r.region_id;let l=ringsBy.get(k);if(!l)ringsBy.set(k,l=[]);(l[r.ring_no]=l[r.ring_no]||[]).push(r.reversed?~r.arc_id:r.arc_id);});
const urls=new Map(all('SELECT id,url FROM source').map(r=>[r.id,r.url]));
const entriesBy=new Map();all('SELECT * FROM entry ORDER BY region_id,seq').forEach(e=>{let l=entriesBy.get(e.region_id);if(!l)entriesBy.set(e.region_id,l=[]);l.push(e);});
const checks=new Map();all('SELECT entry_id,dataset_id,shown_code,shown_name FROM map_check').forEach(c=>{let m=checks.get(c.entry_id);if(!m)checks.set(c.entry_id,m={});m[c.dataset_id]=c;});
const geo={v:2,scale:+meta.scale,ox:+meta.offset_x,oy:+meta.offset_y,arcs,regions:[],rest:ringsBy.get(-1)||[],borders:JSON.parse(meta.modern_borders)},info=[];
all('SELECT * FROM region ORDER BY id').forEach(r=>{const es=entriesBy.get(r.id)||[];
  geo.regions.push({n:r.name,h:es.map(e=>[e.year,e.state]),c:[r.label_lon,r.label_lat],km:r.km2,a:ringsBy.get(r.id)||[]});
  const s=[],f={t:r.note||'',s,e:[],m:[]};
  es.forEach(e=>{if(e.status==='none'){f.e.push(null);f.m.push(null);return;}
    if(e.status==='unverified')f.e.push(0);else{const u=urls.get(e.source_id);let k=s.indexOf(u);if(k<0){k=s.length;s.push(u);}f.e.push(e.status==='approx'?[k,e.quote,0]:[k,e.quote]);}
    const c=checks.get(e.id);f.m.push(c?[c.cliopatria.shown_code,c.cliopatria.shown_name,c.basemaps.shown_code,c.basemaps.shown_name]:null);});
  info.push(f);});
const events=Object.assign({eras:all('SELECT body FROM era ORDER BY seq').map(r=>JSON.parse(r.body))},JSON.parse(meta.events_extra));
const files=[['geo.json',geo],['info.json',info],['events.json',events]];info.forEach((f,i)=>files.push(['info/'+i+'.json',f]));
if(check){const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(q=>[q,x[q]])):x);let diff=0;
  files.slice(0,3).forEach(([n,v])=>{const same=canon(JSON.parse(fs.readFileSync(path.join(site,n))))===canon(v);console.log(n,same?'matches the database':'DIFFERS');if(!same)diff++;});process.exit(diff?1:0);}
fs.mkdirSync(path.join(site,'info'),{recursive:true});files.forEach(([n,v])=>fs.writeFileSync(path.join(site,n),JSON.stringify(v)));
console.log('wrote',files.length,'files; regions',geo.regions.length,'entries',info.reduce((s,f)=>s+f.e.length,0));
