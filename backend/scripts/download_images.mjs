import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
const OUT='frontend/public/fragrances';
mkdirSync(OUT,{recursive:true});
const matches=JSON.parse(readFileSync('backend/ml/data/image_fetch/jina/matches.json','utf8'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,fail=0,skip=0; const fails=[];
for(let i=0;i<matches.length;i++){
  const {id,fid}=matches[i]; const dest=OUT+'/'+id+'.webp';
  if(existsSync(dest) && readFileSync(dest).length>500){ skip++; continue; }
  const url='https://fimgs.net/mdimg/perfume-thumbs/375x500.'+fid+'.webp';
  let done=false;
  for(let a=0;a<3 && !done;a++){
    try{
      const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36','Referer':'https://www.fragrantica.com/'}});
      if(r.ok){ const buf=Buffer.from(await r.arrayBuffer()); if(buf.length>500){ writeFileSync(dest,buf); ok++; done=true; } }
      else if(r.status===404) break;
    }catch(e){}
    if(!done) await sleep(800*(a+1));
  }
  if(!done){ fail++; if(fails.length<300) fails.push({id,fid}); }
  if((i+1)%200===0) console.log('progress',(i+1)+'/'+matches.length,'ok',ok,'fail',fail,'skip',skip);
  await sleep(40);
}
writeFileSync('backend/ml/data/image_fetch/jina/download_summary.json',JSON.stringify({ok,fail,skip,fails},null,1));
console.log('DOWNLOAD DONE ok',ok,'fail',fail,'skip',skip);