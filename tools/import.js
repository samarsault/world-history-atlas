// One-off: builds data/atlas.db from the JSON working files.
// Usage: node tools/import.js <siteDir> <workDir>
const fs=require('fs'),path=require('path'),{DatabaseSync}=require('node:sqlite');
const site=path.resolve(process.argv[2]),work=path.resolve(process.argv[3]),dbFile=path.join(site,'data/atlas.db');
const read=f=>JSON.parse(fs.readFileSync(f));
const geo=read(path.join(site,'geo.json')),info=read(path.join(site,'info.json')),events=read(path.join(site,'events.json'));
const verdicts=read(path.join(work,'evidence/verdicts.json')),conclusions=read(path.join(work,'evidence/conclusions.json')),aliases=read(path.join(work,'evidence/aliases.json')),changes=read(path.join(work,'changes.json'));
if(fs.existsSync(dbFile))fs.unlinkSync(dbFile);
const db=new DatabaseSync(dbFile);db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));db.exec('BEGIN');
const meta=db.prepare('INSERT INTO meta VALUES (?,?)');
meta.run('scale',String(geo.scale));meta.run('offset_x',String(geo.ox));meta.run('offset_y',String(geo.oy));meta.run('modern_borders',JSON.stringify(geo.borders));
meta.run('events_extra',JSON.stringify(Object.fromEntries(Object.entries(events).filter(([k])=>k!=='eras'))));
const ds=db.prepare('INSERT INTO dataset VALUES (?,?,?,?)');
ds.run('cliopatria','Cliopatria (Seshat)','CC BY 4.0','https://github.com/Seshat-Global-History-Databank/cliopatria');
ds.run('basemaps','historical-basemaps','GPL-3.0','https://github.com/aourednik/historical-basemaps');
const insArc=db.prepare('INSERT INTO arc VALUES (?,?)');geo.arcs.forEach((a,i)=>insArc.run(i,JSON.stringify(a)));
const insRing=db.prepare('INSERT INTO ring VALUES (?,?,?,?,?)');
const putRings=(id,rings)=>rings.forEach((refs,n)=>refs.forEach((r,s)=>insRing.run(id,n,s,r<0?~r:r,r<0?1:0)));
putRings(null,geo.rest);
const insRegion=db.prepare('INSERT INTO region VALUES (?,?,?,?,?,?)'),insSource=db.prepare('INSERT OR IGNORE INTO source (url) VALUES (?)'),getSource=db.prepare('SELECT id FROM source WHERE url=?');
const insEntry=db.prepare('INSERT INTO entry (region_id,seq,year,year_to,state,status,source_id,quote) VALUES (?,?,?,?,?,?,?,?)');
const insCheck=db.prepare('INSERT INTO map_check VALUES (?,?,?,?,?,?,?)'),insSeen=db.prepare('INSERT INTO map_seen VALUES (?,?,?,?,?)'),insConc=db.prepare('INSERT INTO conclusion VALUES (?,?)');
const vKey={},cKey={};verdicts.forEach(v=>vKey[v.i+'|'+v.y+'|'+v.p]=v);conclusions.forEach(c=>cKey[c.i+'|'+c.y+'|'+c.p]=c);
let entries=0,noVerdict=0;
geo.regions.forEach((r,i)=>{const f=info[i];insRegion.run(i,r.n,f.t||null,r.c[0],r.c[1],r.km);putRings(i,r.a);
  r.h.forEach((h,k)=>{const e=f.e[k];let status='none',sid=null,quote=null;
    if(e===0)status='unverified';else if(e){status=e.length===3?'approx':'cited';const url=f.s[e[0]];insSource.run(url);sid=getSource.get(url).id;quote=e[1];}
    const id=Number(insEntry.run(i,k,h[0],k+1<r.h.length?r.h[k+1][0]:null,h[1],status,sid,quote).lastInsertRowid);entries++;
    const m=f.m&&f.m[k];if(!m)return;const v=vKey[i+'|'+h[0]+'|'+h[1]],c=cKey[i+'|'+h[0]+'|'+h[1]];if(!v){noVerdict++;}
    [['cliopatria','clio',0],['basemaps','base',2]].forEach(([d,key,o])=>{const x=v?v[key]:{v:'unknown'};insCheck.run(id,d,x.v,x.agree??null,x.conflict??null,m[o],m[o+1]);(x.seen||[]).forEach(s=>insSeen.run(id,d,s[0],s[1],s[2]??null));});
    if(c)insConc.run(id,c.grade);});});
const insMatch=db.prepare('INSERT OR REPLACE INTO name_match VALUES (?,?,?)');Object.entries(aliases).forEach(([k,rel])=>{const [a,b]=k.split('|');insMatch.run(a,b,rel);});
const insChange=db.prepare('INSERT INTO change (region,was_year,was_state,now_year,now_state,reason) VALUES (?,?,?,?,?,?)');
changes.forEach(c=>insChange.run(c.region,c.was?c.was[0]:null,c.was?c.was[1]:null,c.now?c.now[0]:null,c.now?c.now[1]:null,c.why??null));
const insEra=db.prepare('INSERT INTO era VALUES (?,?,?)');events.eras.forEach((e,i)=>insEra.run(i,e.year,JSON.stringify(e)));
db.exec('COMMIT');db.exec('VACUUM');
console.log('regions',geo.regions.length,'entries',entries,'entries with no map verdict found',noVerdict,'bytes',fs.statSync(dbFile).size);
