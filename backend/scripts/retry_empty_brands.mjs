import { writeFileSync, readFileSync } from 'node:fs';
const OUT='backend/ml/data/image_fetch/jina';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function parseCards(text){
  const rows=[];
  const re=new RegExp('### ([^\\n]+?)\\]\\(https://www\\.fragrantica\\.com/perfume/([^/]+)/([^\\s")]+)-(\\d+)\\.html','g');
  let m;
  while((m=re.exec(text))!==null){
    const ys=m[1].match(/\b(?:18|19|20)\d{2}\b/g);
    const gender=/\bfemale\b/.test(m[1])?'women':(/\bmale\b/.test(m[1])?'men':'unisex');
    rows.push([m[2].toLowerCase(),m[3].toLowerCase(),m[4],ys?ys[ys.length-1]:'',gender].join('|'));
  }
  return rows;
}
const targets=JSON.parse(readFileSync(OUT+'/retry_brands.json','utf8'));
let fixed=0,still=0; const stillList=[];
for(const b of targets){
  const f=OUT+'/'+b+'.tsv';
  let cur=''; try{ cur=readFileSync(f,'utf8'); }catch(e){}
  if(cur.trim()){ fixed++; continue; }
  let done=false;
  for(let a=0;a<3 && !done;a++){
    try{
      const r=await fetch('https://r.jina.ai/https://www.fragrantica.com/designers/'+b+'.html');
      const t=await r.text();
      if(r.status===200){ const rows=parseCards(t); if(rows.length){ writeFileSync(f,rows.join('\n')+'\n'); console.log('FIXED',b,rows.length); done=true; fixed++; } }
    }catch(e){}
    if(!done) await sleep(5000+a*4000);
  }
  if(!done){ console.log('STILL EMPTY',b); still++; stillList.push(b); }
  await sleep(2000);
}
writeFileSync(OUT+'/retry_progress.json',JSON.stringify({fixed,still,stillList},null,1));
console.log('RETRY DONE fixed',fixed,'still',still);