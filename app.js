(function(){
  const $=s=>document.querySelector(s);
  const themeSel=$('#theme'); const root=document.documentElement;
  function applyTheme(name){ root.className=''; if(name!=='sleek') root.classList.add(name); localStorage.setItem('aowi_theme',name); }
  applyTheme(localStorage.getItem('aowi_theme')||'sleek'); themeSel.value=localStorage.getItem('aowi_theme')||'sleek';
  themeSel.addEventListener('change', e=>applyTheme(e.target.value));

  const file=$('#file'), demoBtn=$('#demo'), analyzeBtn=$('#analyze'), axisSideEl=$('#axisSide'), postureEl=$('#posture');
  const newsToggle=$('#newsToggle'), copyBtn=$('#copy'), exportBtn=$('#export');
  const tickets=$('#tickets'), state=$('#state'), status=$('#status'), newsBox=$('#news'); const clock=$('#clock');
  const spinner=document.querySelector('#spinner');
  const canvas=document.createElement('canvas'); canvas.width=1400; canvas.height=900; const ctx=canvas.getContext('2d');
  let images=[], lastPlain='';

  // SW + install
  let deferredPrompt=null; window.addEventListener('beforeinstallprompt',(e)=>{e.preventDefault(); deferredPrompt=e; document.getElementById('installBtn').onclick=()=>{deferredPrompt?.prompt(); deferredPrompt=null;};});
  if('serviceWorker' in navigator){ window.addEventListener('load', ()=>navigator.serviceWorker.register('sw.js')); }
  setInterval(()=>{const d=new Date(); clock.textContent=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' • '+Intl.DateTimeFormat().resolvedOptions().timeZone;},1000);

  // Demo image (embedded tiny PNG gradient)
  const demoPNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAAB4CAYAAABV4nLQAAAACXBIWXMAAAsSAAALEgHS3X78AAABH0lEQVR4nO3VwQmDMBBF0T4+3m7m0d2zK9Rj0w6WQ9jQ7o8M3l7Qbqg4wX1qgJ6z4Q0G3O1v0C8f3b7o4YFZcQm2S3s4w7V7+L5gCw5mYwF8qF0lq3wS6Qb8e6k9dQm3M4g9gq4bEoYkqv4E2mP8F2Xx8y0yYmZ2p7m2jv8C0o3C6qX4qg3vX3Dk7fQ2Q1wJYy1bqJg1g2oY9rC8y0uWq8r0q7mGS4rZz7oPzQm+Qb1uC6o7b3Y1lq2gTg9kOq0m8A2m1x2zBf0Q9P6nY9y5r6d0oAAAAASUVORK5CYII=';

  // File load
  file.addEventListener('change', async (e)=>{
    images=[]; for(const f of e.target.files){ try{ const u=URL.createObjectURL(f); const im=new Image(); im.src=u; await im.decode(); images.push({img:im,u}); }catch{ status.textContent='Unsupported image; use PNG/JPG.'; } }
    status.textContent=`Loaded ${images.length} image(s).`;
  });
  demoBtn.addEventListener('click', async()=>{ const im=new Image(); im.src=demoPNG; await im.decode(); images=[{img:im,u:'demo'}]; status.textContent='Demo loaded.'; });

  // helpers
  function sma(a,p){const o=[];let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=p)s-=a[i-p];o.push(i>=p-1?s/p:a[i]);}return o;}
  function ema(a,p){const k=2/(p+1);const o=[];let e=a[0];for(let i=0;i<a.length;i++){e=i?(a[i]*k+e*(1-k)):a[0];o.push(e);}return o;}
  function rsi(cl,p=14){let g=[],l=[];for(let i=1;i<cl.length;i++){const d=cl[i]-cl[i-1];g.push(Math.max(0,d));l.push(Math.max(0,-d));}g=sma(g,p);l=sma(l,p);const o=[50];for(let i=1;i<cl.length;i++){const rs=(g[i-1]||1e-6)/(l[i-1]||1e-6);o.push(100-100/(1+rs));}return o;}
  function macd(cl,a=12,b=26,s=9){const e1=ema(cl,a),e2=ema(cl,b);const m=e1.map((v,i)=>v-(e2[i]||v));const sig=ema(m,s);return {hist:m.map((v,i)=>v-(sig[i]||0))};}
  function boll(cl,p=20,k=2){const m=sma(cl,p),o=[];for(let i=0;i<cl.length;i++){const a=Math.max(0,i-p+1),sl=cl.slice(a,i+1),u=m[i],sd=Math.sqrt(sl.reduce((s,v)=>s+(v-u)*(v-u),0)/Math.max(1,sl.length));o.push({bw:(k*sd)/(u||1)});}return o;}
  function linreg(x,y){const n=x.length,sx=x.reduce((a,b)=>a+b,0),sy=y.reduce((a,b)=>a+b,0),sxx=x.reduce((a,b)=>a+b*b,0),sxy=x.reduce((a,b,i)=>a+b*y[i],0);const d=n*sxx-sx*sx||1e-6;const m=(n*sxy-sx*sy)/d;const b=(sy-m*sx)/n;return {m,b};}
  function avg(x0,y0,w,h){const d=ctx.getImageData(x0,y0,w,h).data;let r=0,g=0,b=0,n=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];n++;}return[r/n,g/n,b/n];}
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  function drawFit(img){const sc=Math.min(canvas.width/img.width,canvas.height/img.height);const w=img.width*sc,h=img.height*sc,x=(canvas.width-w)/2,y=(canvas.height-h)/2;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#0b0f17';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,x,y,w,h);return {x,y,w,h,scale:sc};}
  function parseNums(t){const r=/(?:\d{3,4}(?:\\.\\d+)?)/g;const a=[];let m;while((m=r.exec(t))!==null){a.push(parseFloat(m[0]));}return a;}

  function sampleStrip(rect){const {x,y,w,h}=rect,step=Math.max(2,Math.floor(w/240));const H=[],L=[],C=[];const bg=avg(x,y,w,Math.min(20,h));
    for(let xi=x;xi<x+w;xi+=step){let hi=null,lo=null;
      for(let yi=y;yi<y+h;yi++){const p=ctx.getImageData(xi,yi,1,1).data;if(dist([p[0],p[1],p[2]],bg)>30){hi=yi;break;}}
      for(let yi=y+h-1;yi>=y;yi--){const p=ctx.getImageData(xi,yi,1,1).data;if(dist([p[0],p[1],p[2]],bg)>30){lo=yi;break;}}
      if(hi==null||lo==null) continue; const closeY=lo-Math.min(5,lo-y); H.push(hi);L.push(lo);C.push(closeY); }
    return {H,L,C};
  }
  async function tryOCR(rect){
    try{
      if(window.__NO_OCR__ || !window.Tesseract) return null;
      const tmp=document.createElement('canvas'); tmp.width=rect.w; tmp.height=rect.h;
      tmp.getContext('2d').drawImage(canvas,rect.x,rect.y,rect.w,rect.h,0,0,rect.w,rect.h);
      const {data:{text}}=await Tesseract.recognize(tmp.toDataURL('image/png'),'eng');
      const nums=parseNums(text).filter(v=>v>100&&v<10000); if(nums.length<2) return null;
      const ys=[],xs=[]; for(let i=0;i<nums.length;i++){xs.push(nums[i]);ys.push(rect.y+(i/(nums.length-1))*rect.h);} return linreg(ys,xs);
    }catch(_){ return null; }
  }

  async function measure(img){
    const fit=drawFit(img); const stripW=Math.round(fit.w*0.12); const sx=(axisSideEl.value==='right')?fit.x+fit.w-stripW:fit.x; const region={x:sx,y:fit.y,w:stripW,h:fit.h};
    const map=await tryOCR(region);
    const s=sampleStrip(region);
    if(map){ const closes=s.C.map(py=> map.m*py + map.b), highs=s.H.map(py=> map.m*py + map.b), lows=s.L.map(py=> map.m*py + map.b);
      const ATR=(function(H,L,C,p=14){const tr=[];for(let i=0;i<H.length;i++){if(i===0){tr.push(H[i]-L[i]);}else{tr.push(Math.max(H[i]-L[i],Math.abs(H[i]-C[i-1]),Math.abs(L[i]-C[i-1])));}}return sma(tr,p).at(-1)||2;})(highs,lows,closes);
      const RSI=rsi(closes,14).at(-1)||50, MACD=macd(closes).hist.at(-1)||0, BB=boll(closes).at(-1).bw||0.02;
      const X=[...Array(closes.length).keys()], {m}=linreg(X,closes); const trend=m>0?'Up':(m<0?'Down':'Sideways');
      return {atr:ATR,last:closes.at(-1),rsi:RSI,macdh:MACD,bb:BB,trend,ocr:true};
    }else{
      const sc=100/(s.C.at(-1)||100); const cl=s.C.map(v=>v*sc), hi=s.H.map(v=>v*sc), lo=s.L.map(v=>v*sc);
      const ATRrel=(function(H,L,C,p=14){const tr=[];for(let i=0;i<H.length;i++){if(i===0){tr.push(H[i]-L[i]);}else{tr.push(Math.max(H[i]-L[i],Math.abs(H[i]-(C[i-1]||C[i])),Math.abs(L[i]-(C[i-1]||C[i])));}}return sma(tr,p).at(-1)||2;})(hi,lo,cl);
      const RSI=rsi(cl,14).at(-1)||50, MACD=macd(cl).hist.at(-1)||0, BB=boll(cl).at(-1).bw||0.02;
      const X=[...Array(cl.length).keys()], {m}=linreg(X,cl); const trend=m>0?'Up':(m<0?'Down':'Sideways');
      return {atr:Math.max(0.5,Math.min(12,(ATRrel/2)*4.0)), last:0, rsi:RSI, macdh:MACD, bb:BB, trend, ocr:false};
    }
  }

  function confluence(M){
    let s=60; if(M.bb<0.015) s+=8;
    if(M.trend==='Up' && M.rsi>52 && M.macdh>0) s+=12;
    if(M.trend==='Down' && M.rsi<48 && M.macdh<0) s+=12;
    if(M.rsi>55 || M.rsi<45) s+=6;
    return Math.max(0,Math.min(100,Math.round(s)));
  }

  async function fetchWithTimeout(url, ms=1500){
    const ctrl=new AbortController(); const id=setTimeout(()=>ctrl.abort(), ms);
    try{ const res=await fetch(url,{signal:ctrl.signal}); clearTimeout(id); return res; }catch(e){ clearTimeout(id); throw e; }
  }
  async function getNewsBias(){
    const url="https://news.google.com/rss/search?q=gold%20OR%20XAUUSD%20when%3A1d&hl=en-US&gl=US&ceid=US:en";
    const prefixes=["https://r.jina.ai/http://","https://r.jina.ai/https://","https://api.allorigins.win/raw?url="];
    for(const p of prefixes){
      try{ const r=await fetchWithTimeout(p+url,1200); if(!r.ok) continue; const t=(await r.text()).toLowerCase();
        const hawk=(t.match(/fed|hike|rates rise|hawkish|yields jump|strong jobs|inflation hotter|cpi beats|ppi beats/g)||[]).length;
        const dove=(t.match(/cut|dovish|recession|yields fall|misses|cpi cools|ppi cools|risk-off|safe haven/g)||[]).length;
        const geo =(t.match(/geopolit|conflict|war|escalation|middle east|taiwan|ukraine/g)||[]).length;
        return {bias:(dove+geo)-hawk};
      }catch(e){}
    } return {bias:0};
  }

  function minuteWindows(M, newsBias){
    const now=new Date(); const tzLocal=Intl.DateTimeFormat().resolvedOptions().timeZone;
    function at(tz,hm){const [H,MM]=hm.split(':'), base=new Date(now.toLocaleString('en-US',{timeZone:tz})); base.setHours(+H,+MM,0,0); return new Date(base.toLocaleString('en-US',{timeZone:tzLocal}));}
    const defs=[
      {label:'London Open',tz:'Europe/London',start:'08:00',dur:120,bias:'Breakout'},
      {label:'US 08:30 Data',tz:'America/New_York',start:'08:30',dur:60,bias:'Breakout'},
      {label:'COMEX Open',tz:'America/New_York',start:'08:20',dur:25,bias:'Breakout'},
      {label:'NYSE Open',tz:'America/New_York',start:'09:30',dur:60,bias:'Breakout'},
      {label:'LBMA AM Fix',tz:'Europe/London',start:'10:30',dur:20,bias:'Situational'},
      {label:'LBMA PM Fix',tz:'Europe/London',start:'15:00',dur:25,bias:'Situational'},
      {label:'London Close',tz:'Europe/London',start:'16:00',dur:60,bias:'Mean-reversion'},
      {label:'Asia Pulse',tz:'Asia/Tokyo',start:'09:00',dur:60,bias:'Mean-reversion'}
    ];
    const base=confluence(M); const wins=[];
    defs.forEach(d=>{ const s=at(d.tz,d.start), e=new Date(s.getTime()+d.dur*60000);
      for(let t=new Date(s.getTime()-10*60000); t<new Date(e.getTime()+10*60000); t=new Date(t.getTime()+10*60000)){
        const score=Math.max(0,Math.min(100,Math.round(base+(d.bias==='Breakout'?+6:(d.bias==='Mean-reversion'?-2:0)) + newsBias*4)));
        const P=Math.max(5,Math.min(95,Math.round(30+(score-50)*0.7)));
        let dir='Wait'; if(d.bias==='Breakout'&&M.trend==='Up'&&M.rsi>52&&M.macdh>0) dir='LONG';
        if(d.bias==='Breakout'&&M.trend==='Down'&&M.rsi<48&&M.macdh<0) dir='SHORT'; if(d.bias==='Mean-reversion') dir='Fade';
        wins.push({label:d.label,time:t,end:new Date(t.getTime()+10*60000),bias:d.bias,dir,score,P});
      } });
    return wins.sort((a,b)=>a.time-b.time);
  }

  function computePrices(M, dir){
    const atr=M.atr||2, ref=M.last||0; const band=atr*0.03;
    if(dir==='LONG'){ const base=ref+0.25*atr; return {entryL:base-band/2,entryH:base+band/2,sl:base-1.0*atr,tp1:base+0.8*atr,tp2:base+1.6*atr,tp3:base+2.4*atr}; }
    if(dir==='SHORT'){ const base=ref-0.25*atr; return {entryL:base-band/2,entryH:base+band/2,sl:base+1.0*atr,tp1:base-0.8*atr,tp2:base-1.6*atr,tp3:base-2.4*atr}; }
    const base=ref; return {entryL:base-0.1*atr,entryH:base+0.1*atr,sl:base+1.0*atr,tp1:base-0.8*atr,tp2:base-1.6*atr,tp3:base-2.4*atr};
  }
  const fmt=v=>v>0? v.toFixed(2) : '∼';

  function render(M, wins){
    document.getElementById('kTrend').textContent=M.trend; document.getElementById('kATR').textContent=(M.atr||0).toFixed(2);
    document.getElementById('kRSI').textContent=(M.rsi||0).toFixed(0); document.getElementById('kMACD').textContent=(M.macdh||0).toFixed(2); document.getElementById('kBB').textContent=((M.bb||0)*100).toFixed(1)+'%';
    tickets.innerHTML=''; const now=new Date(); const lines=[];
    wins.forEach(w=>{ const p=computePrices(M,w.dir); const el=document.createElement('div'); el.className='ticket'; if(now>=w.time&&now<=w.end) el.classList.add('active');
      const pill=w.bias==='Breakout'?'p-break':(w.bias==='Mean-reversion'?'p-mean':'p-situ'); const dirc=w.dir==='LONG'?'long':(w.dir==='SHORT'?'short':'fade');
      el.innerHTML=`<div class="head"><div class="pill ${pill}">${w.bias}</div>
        <div class="time">${w.label} • ${w.time.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}–${w.end.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</div></div>
        <div class="dir"><b class="${dirc}">${w.dir}</b><div class="mut">Score ${w.score} • P≈${w.P}%</div></div>
        <div class="pricebox">
          <div class="cell"><div class="k">Entry</div><div class="v">${fmt(p.entryL)}–${fmt(p.entryH)}</div></div>
          <div class="cell"><div class="k">TP1</div><div class="v">${fmt(p.tp1)}</div></div>
          <div class="cell"><div class="k">TP2</div><div class="v">${fmt(p.tp2)}</div></div>
          <div class="cell"><div class="k">TP3</div><div class="v">${fmt(p.tp3)}</div></div>
          <div class="cell" style="grid-column:1 / -1"><div class="k">Stop</div><div class="v">${fmt(p.sl)}</div></div>
        </div>`;
      tickets.appendChild(el);
      lines.push(`${w.time.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}-${w.end.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} • ${w.dir} • ${w.label} • Entry ${fmt(p.entryL)}–${fmt(p.entryH)} • TP1 ${fmt(p.tp1)} • TP2 ${fmt(p.tp2)} • TP3 ${fmt(p.tp3)} • SL ${fmt(p.sl)} • Score ${w.score} • P≈${w.P}%`);
    });
    lastPlain=lines.join('\\n');
  }

  async function run(){
    if(images.length===0){ status.textContent='Select screenshots or tap Load Demo.'; }
    spinner.classList.remove('hidden'); state.textContent='Analyzing…';
    try{
      let M=null; for(const it of (images.length?images:[{img:new Image()}])){ M=await measure(it.img); }
      const newsBias = newsToggle.checked ? (await getNewsBias()).bias : 0;
      if(newsToggle.checked){ newsBox.textContent = newsBias>1? 'Bullish tilt (+)' : newsBias<-1? 'Bearish tilt (-)' : 'Neutral'; }
      const wins=minuteWindows(M,newsBias);
      render(M,wins);
      status.textContent=`${M.ocr?'OCR price map ok':'SafeMode (no absolute price)'} • Trend ${M.trend} • ATR≈$${(M.atr||0).toFixed(2)} • RSI≈${(M.rsi||0).toFixed(0)} • MACD≈${(M.macdh||0).toFixed(2)} • BB≈${((M.bb||0)*100).toFixed(1)}%`;
      state.textContent='Signals ready.';
    }catch(e){
      status.textContent='Error: '+(e?.message||e); state.textContent='Error';
    }finally{ spinner.classList.add('hidden'); }
  }
  analyzeBtn.addEventListener('click', run);
  copyBtn.addEventListener('click', async()=>{ try{ await navigator.clipboard.writeText(lastPlain||''); copyBtn.textContent='Copied ✓'; setTimeout(()=>copyBtn.textContent='Copy',1200);}catch(e){} });
  exportBtn.addEventListener('click', ()=>{ const blob=new Blob([lastPlain||''], {type:'text/plain'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='AOWI_24h_Actions.txt'; a.click(); });
})();