'use strict';

/** Headless Chrome CDP audit: 8 sims, 4 tabs, desktop/mobile & domComplete latency. */
const {spawn}=require('node:child_process'),fs=require('node:fs'),http=require('node:http'),net=require('node:net'),os=require('node:os'),path=require('node:path');
const MIME={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const DIR=path.resolve(process.argv[process.argv.indexOf('--studio-dir')+1]||path.resolve(__dirname,'..','_site'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),bin=[process.env.CHROME_PATH,'/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>p&&fs.existsSync(p));

async function run(){
  if(!bin)process.exit(2);
  const srv=http.createServer((q,s)=>{const f=path.resolve(DIR,decodeURIComponent((q.url||'/').split('?')[0].replace(/^\/+/,'')||'index.html'));if(!f.startsWith(DIR)||!fs.existsSync(f))return s.writeHead(404).end();s.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(s);});
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const port=await new Promise((res,rej)=>{const s=net.createServer();s.once('error',rej);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>res(p));});});
  const prof=fs.mkdtempSync(path.join(os.tmpdir(),'qas-')),proc=spawn(bin,['--headless=new',`--remote-debugging-port=${port}`,`--user-data-dir=${prof}`,'--window-size=1366,900','--no-first-run','--no-default-browser-check','--disable-gpu',...(process.platform==='linux'?['--no-sandbox','--disable-dev-shm-usage']:[]),'about:blank'],{stdio:'ignore'});
  try{
    let wsUrl=null;for(let i=0;i<100&&!wsUrl;i++){try{wsUrl=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page')?.webSocketDebuggerUrl;}catch{}if(!wsUrl)await sleep(200);}
    const ws=new WebSocket(wsUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
    let mid=0;const pend=new Map(),errs=[];
    ws.onmessage=d=>{const m=JSON.parse(d.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown'||(m.method==='Log.entryAdded'&&m.params?.entry?.level==='error'&&!/favicon/.test((m.params?.entry?.url||'')+(m.params?.entry?.text||''))))errs.push(m);};
    const send=(method,params={})=>new Promise((res,rej)=>{const id=++mid;pend.set(id,{resolve:res,reject:rej});ws.send(JSON.stringify({id,method,params}));});
    const ev=expression=>send('Runtime.evaluate',{expression,returnByValue:true}).then(r=>r.result?.value);
    for(const m of['Page.enable','Runtime.enable','Log.enable'])await send(m);
    await send('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:`http://127.0.0.1:${srv.address().port}/`});
    for(let w=0;w<40;w++){await sleep(50);if(await ev('document.readyState')==='complete')break;}
    const perf=await ev('Math.round(performance.getEntriesByType("navigation")[0]?.domComplete||0)'),pills=await ev('[...document.querySelectorAll("#sim-pills button")].map(b=>b.dataset.sim)');
    if(pills.length!==8)throw new Error(`Expected 8 sims, got ${pills.length}`);
    for(const sid of pills){
      await ev(`document.querySelector('#sim-pills [data-sim="${sid}"]').click()`);
      const r=await ev('(()=>{const s=[...document.querySelectorAll("#tab-sims svg")];return{n:s.length,e:s.filter(x=>!x.querySelector("path,rect")).length,k:document.querySelectorAll("#sim-kpis .kpi").length}})()');
      if(r.n!==2||r.e>0||r.k!==4)throw new Error(`Sim ${sid}: ${JSON.stringify(r)}`);
    }
    for(const t of['sims','atlas','parity','workspace']){
      await ev(`document.getElementById('t-${t}').click()`);await sleep(60);
      const c=await ev('(()=>{const v=document.getElementById("mol3d-canvas"),d=v.getContext("2d").getImageData(0,0,v.width,v.height).data,u=new Set();for(let i=0;i<d.length;i+=240)u.add((d[i]>>4)+","+(d[i+1]>>4)+","+(d[i+2]>>4));return{ov:document.documentElement.scrollWidth>document.documentElement.clientWidth+2,b:u.size}})()');
      if(c.ov||c.b<3)throw new Error(`Tab ${t}: ${JSON.stringify(c)}`);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(50);
    if(await ev('document.documentElement.scrollWidth>document.documentElement.clientWidth+2'))throw new Error('Mobile overflow');
    await ev('document.getElementById("btn-tour").click()');await sleep(220);
    const wsTxt=await ev('document.getElementById("ws-count").textContent');
    if(!String(wsTxt).startsWith('1 packet')||errs.length)throw new Error(`Tour/errs: ${wsTxt} ${JSON.stringify(errs)}`);
    console.log(`Chrome E2E PASSED | domComplete=${perf}ms | 8/8 sims & 4/4 tabs | MobileOverflow=false | Errors=0`);ws.close();
  }finally{try{proc.kill();}catch{}srv.close();try{fs.rmSync(prof,{recursive:true,force:true});}catch{}}
}
run().catch(e=>{console.error(e);process.exit(1);});
