
const { chromium } = require('playwright-core');
const fs = require('fs'); const path=require('path');
const URL_ = process.env.URL || 'http://localhost:3004/v2';
const CLIP = process.env.CLIP ? JSON.parse(process.env.CLIP) : null; const CS = +(process.env.CSCALE||1);
const theme = process.env.THEME || 'light';
const out = process.env.OUT; const dpr = +(process.env.DPR||2); const fps = +(process.env.FPS||60);
const W=1440, H=+(process.env.VH||1000);
const plan = JSON.parse(fs.readFileSync(process.env.PLAN,'utf8'));
function monotone(keys){ const n=keys.length, xs=keys.map(k=>k[0]), ys=keys.map(k=>k[1]);
  const d=[],m=[]; for(let i=0;i<n-1;i++) d.push((ys[i+1]-ys[i])/(xs[i+1]-xs[i]));
  m[0]=0; m[n-1]=0; for(let i=1;i<n-1;i++){ m[i]= d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2; }
  for(let i=0;i<n-1;i++){ if(d[i]===0){m[i]=m[i+1]=0;continue;} const a=m[i]/d[i], b=m[i+1]/d[i]; const s=a*a+b*b; if(s>9){const t=3/Math.sqrt(s); m[i]=t*a*d[i]; m[i+1]=t*b*d[i];} }
  return t=>{ if(t<=xs[0])return ys[0]; if(t>=xs[n-1])return ys[n-1]; let i=0; while(t>xs[i+1])i++; const h=xs[i+1]-xs[i], s=(t-xs[i])/h;
    const h00=2*s**3-3*s**2+1,h10=s**3-2*s**2+s,h01=-2*s**3+3*s**2,h11=s**3-s**2; return h00*ys[i]+h10*h*m[i]+h01*ys[i+1]+h11*h*m[i+1]; } }
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const b = await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/local/bin/chromium', args:['--hide-scrollbars','--force-device-scale-factor='+dpr,'--disable-gpu-vsync','--force-color-profile=srgb','--font-render-hinting=none']});
  const ctx = await b.newContext({viewport:{width:W,height:H}, deviceScaleFactor:dpr, colorScheme:theme, reducedMotion:'no-preference'});
  const w = await ctx.newPage(); await w.goto(URL_,{waitUntil:'networkidle',timeout:90000}); await w.evaluate(async()=>{ for(let y=0;y<document.documentElement.scrollHeight;y+=600){scrollTo(0,y); await new Promise(r=>setTimeout(r,120));} }); await w.waitForTimeout(1500); await w.close();
  const p = await ctx.newPage();
  await p.addInitScript({path: path.join(__dirname,'vt.js')});
  await p.goto(URL_,{waitUntil:'networkidle',timeout:90000});
  await p.evaluate(async()=>{ document.querySelectorAll('img').forEach(i=>{i.loading='eager'; i.decoding='sync';}); await document.fonts.ready; });
  await p.addStyleTag({content:'html,body{scrollbar-width:none!important;cursor:none!important} ::-webkit-scrollbar{display:none} *{cursor:none!important}'});
  await p.evaluate((theme)=>{
    const nav=[...document.querySelectorAll('nav')].find(n=>getComputedStyle(n).position==='fixed'); if(nav) nav.style.setProperty('display','none','important');
    const rc=document.querySelector('[aria-label="Review controls"]'); if(rc) rc.closest('.group').style.setProperty('display','none','important');
    if(theme==='dark'){ const s=document.createElement('style'); s.id='nt'; s.textContent='*,*::before,*::after{transition:none!important}'; document.head.append(s);
      [...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Dark')?.click(); }
  }, theme);
  if(process.env.CSS) await p.addStyleTag({content: require('fs').readFileSync(process.env.CSS,'utf8')});
  await p.waitForTimeout(500);
  await p.evaluate(()=>{ window.__vt.advance(16); document.getElementById('nt')?.remove(); scrollTo(0,0); });
  await p.waitForTimeout(300);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate',{playbackRate:0});
  const yAt = monotone(plan.keys);
  const N = Math.round(plan.duration*fps); const dt=1000/fps*(+(process.env.TS||1));
  const times = plan.sample ? plan.sample.map(s=>Math.round(s*fps)) : null;
  const pend=[]; let f=0; const tStart=Date.now();
  for(let i=0;i<N;i++){
    const y = Math.round(yAt(i/fps));
    await p.evaluate(({dt,y})=>{ window.scrollTo(0, y); window.__vt.advance(dt); }, {dt,y});
    if(times && !times.includes(i)) continue;
    const {data} = await cdp.send('Page.captureScreenshot',{format: process.env.FMT||'png', quality: process.env.FMT==='jpeg'?95:undefined, optimizeForSpeed:true, captureBeyondViewport:false, ...(CLIP?{clip:{x:CLIP.x, y:CLIP.y+y, width:CLIP.w, height:CLIP.h, scale:CS}}:{})});
    pend.push(fs.promises.writeFile(path.join(out, String(times?i:f).padStart(5,'0')+'.'+(process.env.FMT||'png')), Buffer.from(data,'base64'))); f++;
    if(f%120===0) console.log('frame',i,'/',N, ((Date.now()-tStart)/f).toFixed(0)+'ms/f');
  }
  await Promise.all(pend); console.log('done',f,'frames', (Date.now()-tStart)/1000+'s');
  await b.close();
})();