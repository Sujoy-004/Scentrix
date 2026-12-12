#!/usr/bin/env node
// Fetch Fragrantica WebP product images for every fragrance in scentrix_master_cleaned.json.
// Matching: designer page cards (brand/name/year) -> Fragrantica perfume ID -> fimgs.net WebP.
// Resumable: manifest.json + existing files are skipped on re-run. Run with: node fetch_fragrantica_images.mjs
import { readFile, writeFile, mkdir, stat, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CATALOG = path.join(ROOT, 'backend/app/data/scentrix_master_cleaned.json');
const OUT_DIR = path.join(ROOT, 'frontend/public/fragrances');
const WORK_DIR = path.join(ROOT, 'backend/ml/data/image_fetch');
const MANIFEST = path.join(WORK_DIR, 'manifest.json');
const PROGRESS = path.join(WORK_DIR, 'progress.json');
const UA = {'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36','Accept-Language':'en-US,en;q=0.9'};
const IMG_BASE = 'https://fimgs.net/mdimg/perfume-thumbs/375x500.';
const DESIGNER_BASE = 'https://www.fragrantica.com/designers/';
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const CONCURRENCY = 6;
const DESIGNER_DELAY_MS = 500;
const IMG_DELAY_MS = 40;

function decodeEntities(s){
  return s.replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n))
          .replace(/&#x([0-9a-fA-F]+);/g,(_,n)=>String.fromCodePoint(parseInt(n,16)))
          .replace(/&eacute;/g,'é').replace(/&egrave;/g,'è').replace(/&ecirc;/g,'ê')
          .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#039;|&apos;/g,"'")
          .replace(/&nbsp;/g,' ').replace(/&rsquo;/g,'’');
}
function parseCards(html){
  const cards=[];
  const re=/href="\/perfume\/([^"\/]+)\/([^"/]+)-(\d+)\.html"[^>]*aria-label="([^"]+)"/g;
  let m;
  while((m=re.exec(html))!==null){
    const aria=decodeEntities(m[4]);
    const years=aria.match(/\b(18|19|20)\d{2}\b/g);
    cards.push({brandSlug:m[1].toLowerCase(), nameSlug:m[2].toLowerCase(), fid:m[3], aria,
      year: years?parseInt(years[years.length-1]):null,
      gender: /female/.test(aria)?'women':(/male/.test(aria)?'men':'unisex')});
  }
  return cards;
}
async function fetchText(url, retries=3){
  let lastErr;
  for(let i=0;i<retries;i++){
    try{
      const r=await fetch(url,{headers:UA,redirect:'follow'});
      if(r.status===404) return {status:404, text:''};
      if(r.status===429||r.status>=500) throw new Error('HTTP '+r.status);
      return {status:r.status, text:await r.text()};
    }catch(e){ lastErr=e; await sleep(800*(i+1)); }
  }
  throw lastErr;
}
async function fetchBinary(url, retries=3){
  let lastErr;
  for(let i=0;i<retries;i++){
    try{
      const r=await fetch(url,{headers:UA});
      if(r.status!==200) throw new Error('HTTP '+r.status);
      const buf=Buffer.from(await r.arrayBuffer());
      if(buf.length<100 || buf.slice(0,4).toString()!=='RIFF') throw new Error('not-webp len='+buf.length);
      return buf;
    }catch(e){ lastErr=e; await sleep(600*(i+1)); }
  }
  throw lastErr;
}
async function mapLimit(items,limit,fn){
  const out=new Array(items.length); let idx=0;
  async function worker(){
    while(idx<items.length){ const i=idx++; out[i]=await fn(items[i],i); }
  }
  await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));
  return out;
}
async function main(){
  const t0=Date.now();
  const master=JSON.parse(await readFile(CATALOG,'utf8'));
  await mkdir(OUT_DIR,{recursive:true}); await mkdir(WORK_DIR,{recursive:true});
  let manifest={};
  if(existsSync(MANIFEST)){ try{ manifest=JSON.parse(await readFile(MANIFEST,'utf8')); }catch{} }
  const brands=[...new Set(master.map(r=>r.brand))].sort();
  console.log('catalog',master.length,'brands',brands.length,'manifest entries',Object.keys(manifest).length);
  // Phase 1: designer pages -> match index
  const index=new Map(); // key brand|name|year -> {fid,aria,gender}; also brand|name -> [entries]
  const designerFailures=[];
  if(existsSync(path.join(WORK_DIR,'designer_index.json'))){
    try{ const saved=JSON.parse(await readFile(path.join(WORK_DIR,'designer_index.json'),'utf8'));
      for(const [k,v] of Object.entries(saved.index)) index.set(k,v);
      console.log('loaded cached designer index keys=',index.size);
    }catch{}
  }
  if(index.size===0){
    let done=0;
    await mapLimit(brands,CONCURRENCY,async(b)=>{
      try{
        const {status,text}=await fetchText(DESIGNER_BASE+b+'.html');
        if(status!==200){ designerFailures.push({brand:b,status}); }
        else{
          for(const c of parseCards(text)){
            if(c.year===null) continue;
            index.set(c.brandSlug+'|'+c.nameSlug+'|'+c.year,{fid:c.fid,gender:c.gender,aria:c.aria});
          }
        }
      }catch(e){ designerFailures.push({brand:b,error:String(e.message||e)}); }
      done++; if(done%50===0) console.log('designers',done+'/'+brands.length,'index',index.size);
      await sleep(DESIGNER_DELAY_MS/CONCURRENCY);
    });
    console.log('designer failures:',JSON.stringify(designerFailures));
    await writeFile(path.join(WORK_DIR,'designer_index.json'),JSON.stringify({index:Object.fromEntries(index),designerFailures}));
  }
  // Phase 2: match catalog rows
  const nameIndex=new Map();
  for(const [k,v] of index){ const parts=k.split('|'); const nk=parts[0]+'|'+parts[1]; if(!nameIndex.has(nk)) nameIndex.set(nk,[]); nameIndex.get(nk).push({year:parts[2],...v}); }
  let exact=0, nameOnly=0; const misses=[];
  for(const r of master){
    const key=r.brand+'|'+r.name+'|'+r.year;
    const hit=index.get(key);
    if(hit){ manifest[r.id]={...hit,match:'exact',image_url:'/fragrances/'+r.id+'.webp',webp_url:IMG_BASE+hit.fid+'.webp'}; exact++; }
    else{
      const cands=nameIndex.get(r.brand+'|'+r.name)||[];
      if(cands.length===1){ const hit2=cands[0]; manifest[r.id]={fid:hit2.fid,match:'name-only-year-'+hit2.year,gender:hit2.gender,image_url:'/fragrances/'+r.id+'.webp',webp_url:IMG_BASE+hit2.fid+'.webp',catalogYear:r.year}; nameOnly++; }
      else misses.push({id:r.id,brand:r.brand,name:r.name,year:r.year,candidates:cands.length});
    }
  }
  console.log('exact',exact,'name-only',nameOnly,'miss',misses.length);
  await writeFile(path.join(WORK_DIR,'matches.json'),JSON.stringify({exact,nameOnly,misses},null,2));
  // Phase 3: download missing webps
  const todo=master.filter(r=>manifest[r.id] && !existsSync(path.join(OUT_DIR,r.id+'.webp')));
  const already=master.length-todo.length-misses.length;
  console.log('to download',todo.length,'already present',already,'misses',misses.length);
  let ok=0,fail=0,bytes=0; const failures=[];
  let doneDl=0;
  await mapLimit(todo,CONCURRENCY,async(r)=>{
    const entry=manifest[r.id];
    try{
      const buf=await fetchBinary(entry.webp_url);
      await writeFile(path.join(OUT_DIR,r.id+'.webp'),buf);
      entry.bytes=buf.length; ok++; bytes+=buf.length;
    }catch(e){ fail++; failures.push({id:r.id,error:String(e.message||e)}); }
    doneDl++;
    if(doneDl%250===0){
      console.log('downloaded',doneDl+'/'+todo.length,'ok',ok,'fail',fail);
      await writeFile(PROGRESS,JSON.stringify({ts:new Date().toISOString(),done:doneDl,total:todo.length,ok,fail,bytes,elapsedMin:+((Date.now()-t0)/60000).toFixed(1)}));
      await writeFile(MANIFEST,JSON.stringify(manifest,null,1));
    }
    await sleep(IMG_DELAY_MS/CONCURRENCY);
  });
  console.log('downloads ok',ok,'fail',fail,'MB',(bytes/1048576).toFixed(1));
  // Phase 4: write image_url into catalog (only for successfully downloaded files)
  let updated=0;
  for(const r of master){
    const entry=manifest[r.id];
    if(entry && existsSync(path.join(OUT_DIR,r.id+'.webp'))){ r.image_url=entry.image_url; updated++; }
    else delete r.image_url;
  }
  const tmp=CATALOG+'.tmp';
  await writeFile(tmp,JSON.stringify(master,null,2)+'\n');
  const {rename}=await import('node:fs/promises');
  await rename(tmp,CATALOG);
  // prune manifest to successful
  const finalManifest={};
  for(const r of master){ const e=manifest[r.id]; if(e && existsSync(path.join(OUT_DIR,r.id+'.webp'))) finalManifest[r.id]=e; }
  await writeFile(MANIFEST,JSON.stringify(finalManifest,null,1));
  const summary={ts:new Date().toISOString(),catalog:master.length,exact,nameOnly,misses:misses.length,updated,downloadOk:ok,downloadFail:fail,downloadMB:+(bytes/1048576).toFixed(1),elapsedMin:+((Date.now()-t0)/60000).toFixed(1),designerFailures};
  await writeFile(path.join(WORK_DIR,'summary.json'),JSON.stringify(summary,null,2));
  console.log('DONE',JSON.stringify(summary));
  if(failures.length) await writeFile(path.join(WORK_DIR,'download_failures.json'),JSON.stringify(failures,null,2));
}
main().catch(e=>{ console.error('FATAL',e); process.exit(1); });
