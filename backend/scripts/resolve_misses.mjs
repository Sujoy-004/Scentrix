import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const args=process.argv.slice(2);
const shard=parseInt(args[0]||'0',10), nshards=parseInt(args[1]||'1',10);
const OUT='backend/ml/data/image_fetch/jina';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const misses=JSON.parse(readFileSync(OUT+'/misses.json','utf8'));
const mine=misses.filter((_,i)=>i%nshards===shard);
const IMGOUT='frontend/public/fragrances';
function slugTitle(s){ return s.split('-').join(' '); }
async function jina(url){
  for(let a=0;a<3;a++){
    try{ const r=await fetch('https://r.jina.ai/'+url); const t=await r.text(); if(r.status===200) return t; if(r.status===429||r.status>=500){ await sleep(6000*(a+1)); continue; } }catch(e){}
    await sleep(3000*(a+1));
  }
  return '';
}
async function candidates(brandName,q){
  const t=await jina('https://html.duckduckgo.com/html/?q='+encodeURIComponent(q));
  if(!t) return [];
  const hits=[...new Set([...t.matchAll(/fragrantica\.com\/perfume\/([^/]+)\/([^\s")]+?)-(\d+)\.html/g)].map(m=>({brand:m[1],slug:m[2],fid:m[3]})))];
  return hits.slice(0,3);
}
async function titleYear(slug){
  const t=await jina('https://www.fragrantica.com/perfume/'+slug+'.html');
  const m=t.match(/^Title:\s*(.+)$/m);
  if(!m) return null;
  const title=m[1];
  const y=title.match(/\b(18|19|20)\d{2}\b\s*$/);
  return {title,year:y?parseInt(y[0],10):null};
}
function brandMatches(ddgBrand,catalogBrand){
  const a=ddgBrand.toLowerCase().replace(/[^a-z0-9]/g,'');
  const b=catalogBrand.toLowerCase().replace(/[^a-z0-9]/g,'');
  return a===b || a.includes(b) || b.includes(a);
}
let ok=0,notfound=0,amb=0; const results=[]; const unmatched=[];
for(let i=0;i<mine.length;i++){
  const m=mine[i];
  const pretty=m.name.split('-').join(' ');
  const brandPretty=m.brand.split('-').join(' ');
  const q='site:fragrantica.com '+brandPretty+' '+pretty+' perfume';
  const cands=await candidates(brandPretty,q);
  const filtered=cands.filter(c=>brandMatches(c.brand,m.brand));
  let chosen=null; let tried=0;
  for(const c of filtered){
    if(tried>=3) break; tried++;
    const slug=c.brand+'/'+c.slug+'-'+c.fid;
    const ty=await titleYear(slug);
    if(!ty) continue;
    if(m.year && ty.year && ty.year===+m.year){ chosen={fid:+c.fid,slug,title:ty.title}; break; }
    if(!m.year && ty.year){ continue; }
    if(!ty.year){ amb++; break; }
  }
  if(!chosen && filtered.length===1 && !m.year){
    const ty=await titleYear(filtered[0].brand+'/'+filtered[0].slug+'-'+filtered[0].fid);
    if(ty) chosen={fid:+filtered[0].fid,slug:filtered[0].brand+'/'+filtered[0].slug+'-'+filtered[0].fid,title:ty.title};
  }
  if(chosen){ ok++; results.push({id:m.id,fid:chosen.fid,slug:chosen.slug,title:chosen.title});
    const dest=IMGOUT+'/'+m.id+'.webp';
    if(!existsSync(dest)){
      const url='https://fimgs.net/mdimg/perfume-thumbs/375x500.'+chosen.fid+'.webp';
      try{ const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.fragrantica.com/'}}); if(r.ok){ const buf=Buffer.from(await r.arrayBuffer()); if(buf.length>500) writeFileSync(dest,buf); } }catch(e){}
    }
  } else { notfound++; unmatched.push({id:m.id,brand:m.brand,name:m.name,year:m.year,cands:filtered.map(c=>c.brand+'/'+c.slug+'-'+c.fid).join(';')}); }
  if((i+1)%25===0) console.log('shard',shard,'resolved',(i+1)+'/'+mine.length,'ok',ok,'nf',notfound);
  await sleep(1200);
}
writeFileSync(OUT+'/resolve_shard'+shard+'.json',JSON.stringify({shard,ok,notfound,unmatched,results},null,1));
console.log('SHARD',shard,'DONE ok',ok,'notfound',notfound);