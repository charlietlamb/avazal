
(()=>{
  const R = { now: performance.now.bind(performance), dnow: Date.now, st: setTimeout.bind(window), ct: clearTimeout.bind(window), si: setInterval.bind(window), ci: clearInterval.bind(window), raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window) };
  const t0 = R.now(), d0 = R.dnow();
  let vt = 0; let id = 1;
  const timers = new Map(); const rafs = new Map();
  performance.now = () => t0 + vt;
  Date.now = () => d0 + vt;
  const OD = Date;
  window.Date = class extends OD { constructor(...a){ if(a.length===0) super(d0+vt); else super(...a);} static now(){return d0+vt;} };
  window.setTimeout = (fn, ms=0, ...args) => { const i=id++; timers.set(i,{fn,at:vt+Math.max(0,+ms||0),args,rep:0}); return i; };
  window.setInterval = (fn, ms=0, ...args) => { const i=id++; const r=Math.max(1,+ms||0); timers.set(i,{fn,at:vt+r,args,rep:r}); return i; };
  window.clearTimeout = window.clearInterval = (i) => timers.delete(i);
  window.requestAnimationFrame = (fn) => { const i=id++; rafs.set(i,fn); return i; };
  window.cancelAnimationFrame = (i) => rafs.delete(i);
  const call = (f,...a)=>{ try{ typeof f==='function' ? f(...a) : (0,eval)(f); }catch(e){ console.error('vt cb', e); } };
  window.__vt = { get t(){return vt;}, advance(ms){
    const end = vt + ms;
    for(let guard=0; guard<10000; guard++){
      let next=null, nid=null;
      for(const [i,t] of timers) if(t.at<=end && (next===null||t.at<next.at)) {next=t;nid=i;}
      if(!next) break;
      vt = Math.max(vt, next.at);
      if(next.rep) next.at += next.rep; else timers.delete(nid);
      call(next.fn, ...next.args);
    }
    vt = end;
    for(const a of document.getAnimations()){
      if(a.timeline && !(a.timeline instanceof DocumentTimeline)) continue;
      if(!a.__vt){ a.__vt=true; a.pause(); a.__t=0; }
      a.__t += ms; a.currentTime = a.__t;
    }
    const cbs=[...rafs.values()]; rafs.clear();
    const ts = t0+vt; for(const f of cbs) call(f, ts);
  }};
})();