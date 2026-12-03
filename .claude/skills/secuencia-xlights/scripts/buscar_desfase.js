// Busca un desfase constante entre la secuencia y el audio: histograma de (inicio - golpe mas cercano)
const fs=require('fs');const [, ,XSQ,ANA]=process.argv;const t=fs.readFileSync(XSQ,'utf8');const A=JSON.parse(fs.readFileSync(ANA,'utf8'));
const ini=[...new Set([...t.matchAll(/<Effect [^>]*startTime="(\d+)"/g)].map(m=>+m[1]))].sort((a,b)=>a-b);
const b=A.beats,bl=(b[b.length-1]-b[0])/(b.length-1);
const near=x=>b.reduce((p,c)=>Math.abs(c-x)<Math.abs(p-x)?c:p);
const h={};for(const s of ini){if(s<b[0]||s>b[b.length-1])continue;let d=s-near(s);const k=Math.round(d/25)*25;h[k]=(h[k]||0)+1}
const top=Object.entries(h).sort((a,c)=>c[1]-a[1]).slice(0,8);console.log('bl',bl.toFixed(0),'inicios',ini.length,'top desfases (ms:n)',top.map(x=>x.join(':')).join(' '));
// pista Beats del xsq frente a nuestros golpes
const m=t.match(/<Element type="timing" name="Beats">([\s\S]*?)<\/Element>/);if(m){const tb=[...m[1].matchAll(/startTime="(\d+)"/g)].map(x=>+x[1]);const d=tb.map(x=>x-near(x)).sort((a,c)=>a-c);console.log('pista Beats',tb.length,'desfase mediano',d[d.length>>1],'p10',d[Math.floor(d.length*.1)],'p90',d[Math.floor(d.length*.9)], 'intervalo mediano', (()=>{const iv=tb.slice(1).map((x,i)=>x-tb[i]).sort((a,c)=>a-c);return iv[iv.length>>1]})());}
