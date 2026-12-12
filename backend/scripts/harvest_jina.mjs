import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
const sliceIdx = process.argv[2];
const brandsPath = process.argv[3];
const OUT = 'backend/ml/data/image_fetch/jina';
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function parseCards(text){
  const cards=[];
  const re = new RegExp('### ([^\\n]+?)\\]\\(https://www\\.fragrantica\\.com/perfume/([^/]+)/([^\\s")]+)-(\\d+)\\.html', 'g');
  let m;
  while((m=re.exec(text))!==null){
    const heading=m[1];
    const brandSlug=m[2].toLowerCase(); const nameSlug=m[3].toLowerCase(); const fid=m[4];
    const ys=heading.match(/\b(?:18|19|20)\d{2}\b/g);
    const year=ys?ys[ys.length-1]:'';
    const gender=/\bfemale\b/.test(heading)?'women':(/\bmale\b/.test(heading)?'men':'unisex');
    cards.push([brandSlug,nameSlug,fid,year,gender].join('|'));
  }
  return cards;
}
async function fetchPage(brand){
  const url='https://r.jina.ai/https://www.fragrantica.com/designers/'+brand+'.html';
  const r=await fetch(url);
  const t=await r.text();
  if(r.status!==200) throw new Error('HTTP '+r.status);
  return t;
}
const brands=JSON.parse(readFileSync(brandsPath,'utf8'));
await mkdir(OUT,{recursive:true});
let ok=0, empty=0, fail=0; const fails=[];
for(const b of brands){
  const outFile=OUT+'/'+b+'.tsv';
  if(existsSync(outFile)) continue;
  let done=false;
  for(let attempt=0;attempt<3 && !done;attempt++){
    try{
      const t=await fetchPage(b);
      const cards=parseCards(t);
      await writeFile(outFile, cards.join('\n')+(cards.length?'\n':''));
      if(cards.length) ok++; else empty++;
      done=true;
    }catch(e){ if(attempt===2){ fail++; fails.push(b+':'+String(e.message||e)); } }
    await sleep(900+attempt*1200);
  }
  await sleep(700);
  if((ok+empty+fail)%10===0) console.log('slice',sliceIdx,'ok',ok,'empty',empty,'fail',fail,'last',b);
}
await writeFile(OUT+'/progress_slice'+sliceIdx+'.json', JSON.stringify({slice:sliceIdx,ok,empty,fail,fails},null,1));
console.log('DONE slice',sliceIdx,'ok',ok,'empty',empty,'fail',fail);