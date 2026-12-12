
import fs from 'node:fs';
const shard=parseInt(process.argv[2]||'0',10), nsh=parseInt(process.argv[3]||'1',10);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DATA='backend/ml/data/image_fetch/jina/';
const still=JSON.parse(fs.readFileSync(DATA+'still_unmatched.json','utf8'));
const mine=still.filter((_,i)=>i%nsh===shard);
const dir=DATA;
const nameIdx=new Map();
for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.tsv'))){
  for(const ln of fs.readFileSync(dir+'/'+f,'utf8').split('\n').filter(Boolean)){
    const [b,n,fid,y,g]=ln.split('|'); if(!b||!fid) continue;
    const key=b+'|'+n; if(!nameIdx.has(key)) nameIdx.set(key,[]);
    const arr=nameIdx.get(key); if(!arr.some(x=>x.fid===fid)) arr.push({year:y,fid,brand:b});
  }
}
const byName=new Map();
for(const [k,v] of nameIdx){ const nm=k.split('|')[1]; if(!byName.has(nm)) byName.set(nm,[]); for(const x of v) byName.get(nm).push(x); }
async function fetchText(url, tries=3){
  for(let a=0;a<tries;a++){
    try{ const r=await fetch(url); if(r.status===200) return await r.text(); if(r.status===429||r.status>=500) await sleep(3000+a*3000); else return null; }
    catch(e){ await sleep(2500+a*2500); }
  }
  return null;
}
async function titleOf(brandSlug,nameSlug,fid){
  const t=await fetchText('https://r.jina.ai/https://www.fragrantica.com/perfume/'+brandSlug+'/'+nameSlug+'-'+fid+'.html');
  if(!t) return null;
  const m=t.match(/^Title:\s*(.+)$/m); return m?m[1]:null;
}
function nameTokens(slug){ return slug.split('-').filter(w=>w.length>2 && !['the','for','her','him','des','les','de','d'].includes(w)); }
function titleMatchesName(title, slug){
  const tl=title.toLowerCase();
  return nameTokens(slug).every(tok=>tl.includes(tok));
}
const STOP=new Set(['the','for','her','him','des','les','de','d','du','a','an','in','on']);
function displayName(nameSlug){ return nameSlug.split('-').filter(w=>!STOP.has(w)).join(' '); }
async function ddgCandidates(q){
  const t=await fetchText('https://r.jina.ai/https://html.duckduckgo.com/html/?q='+encodeURIComponent(q));
  if(!t) return [];
  const seen=new Set(), out=[];
  for(const m of t.matchAll(/fragrantica\.com\/perfume\/([^/\s")]+)\/([^\s")]+?)-(\d+)\.html/g)){
    const k=m[1]+'/'+m[2]+'-'+m[3]; if(seen.has(k)) continue; seen.add(k);
    out.push({brandSlug:m[1],nameSlug:m[2],fid:m[3]});
  }
  return out;
}
async function download(id,fid){
  const url='https://fimgs.net/mdimg/perfume-thumbs/375x500.'+fid+'.webp';
  const dest='frontend/public/fragrances/'+id+'.webp';
  if(fs.existsSync(dest) && fs.statSync(dest).size>500) return true;
  for(let a=0;a<3;a++){
    try{
      const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.fragrantica.com/'}});
      if(r.ok){ const buf=Buffer.from(await r.arrayBuffer()); if(buf.length>500 && buf.slice(0,4).toString()==='RIFF' && buf.slice(8,12).toString()==='WEBP'){ fs.writeFileSync(dest,buf); return true; } }
    }catch(e){}
    await sleep(1500+a*1500);
  }
  return false;
}
const results=[], unmatched=[];
for(const rec of mine){
  let chosen=null, how=null;
  // 1) TSV any-brand name candidates with exact catalog year
  const cands=(byName.get(rec.name)||[]).filter(c=>String(rec.year)===String(c.year));
  const uniqFids=[...new Set(cands.map(c=>c.fid))];
  for(const fid of uniqFids){
    const cand=cands.find(c=>c.fid===fid);
    const title=await titleOf(cand.brand,cand.brand==='x'?'':rec.name,fid);
    await sleep(1200);
    if(title && titleMatchesName(title, rec.name) && title.includes(String(rec.year))){ chosen={fid,brandSlug:cand.brand,nameSlug:rec.name,title,how:'tsv-alias'}; break; }
  }
  // 1b) same-brand TSV candidates with empty year -> title verify
  if(!chosen){
    const same=(nameIdx.get(rec.brand+'|'+rec.name)||[]).filter(c=>!c.year);
    for(const fid of [...new Set(same.map(c=>c.fid))]){
      const title=await titleOf(rec.brand,rec.name,fid);
      await sleep(1200);
      if(title && titleMatchesName(title, rec.name) && (title.includes(String(rec.year)) || rec.year==null)){ chosen={fid,brandSlug:rec.brand,nameSlug:rec.name,title,how:'tsv-noyear'}; break; }
    }
  }
  // 2) DDG quoted + plain retries
  if(!chosen){
    const dn=displayName(rec.name);
    const queries=['"'+dn+'" fragrantica perfume', rec.brand.replace(/-/g,' ')+' '+dn+' perfume fragrantica', dn+' site:fragrantica.com perfume'];
    outer:
    for(const q of queries){
      const hits=await ddgCandidates(q); await sleep(1200);
      for(const h of hits.slice(0,5)){
        const title=await titleOf(h.brandSlug,h.nameSlug,h.fid); await sleep(1200);
        if(title && titleMatchesName(title, rec.name) && title.includes(String(rec.year))){ chosen={fid:h.fid,brandSlug:h.brandSlug,nameSlug:h.nameSlug,title,how:'ddg2:'+q}; break outer; }
      }
    }
  }
  if(chosen){
    const ok=await download(rec.id, chosen.fid);
    results.push({id:rec.id,fid:chosen.fid,brandSlug:chosen.brandSlug,nameSlug:chosen.nameSlug,how:chosen.how,title:chosen.title,downloaded:ok});
    console.log((ok?'OK  ':'DLFAIL ')+rec.id+' fid='+chosen.fid+' via '+chosen.how);
    await sleep(700);
  } else {
    unmatched.push(rec.id);
    console.log('MISS '+rec.id);
  }
  fs.writeFileSync(DATA+'resolve2_shard'+shard+'.json', JSON.stringify({results,unmatched},null,2));
}
console.log('SHARD',shard,'DONE ok='+results.length+' miss='+unmatched.length);
