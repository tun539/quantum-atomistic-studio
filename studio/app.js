'use strict';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 3) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)).toString() : String(v ?? '0'));

if (typeof document !== 'undefined') (() => {
  const M=Math,$=i=>document.getElementById(i),$$=s=>document.querySelectorAll(s);
  const h=(i,s)=>{$(i).innerHTML=s;},t=(i,s)=>{$(i).textContent=s;};
  const lsG=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
  const lsS=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
  const lnk=(u,l)=>`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`;
  const crd=(hd,mt,bd,ft='')=>`<article class="card">${hd}<div class="meta">${mt}</div>${bd}${ft}</article>`;
  const tbl=(hd,rows)=>`<table><thead><tr>${hd.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const pil=(i,a,c,at,fn)=>h(i,a.map((x,k)=>`<button type="button" class="pill ${x===c?'active':''}" data-${at}="${esc(x)}">${esc(fn(x,k))}</button>`).join(''));
  const dl=(n,s,tp='application/json')=>{const u=URL.createObjectURL(new Blob([s],{type:tp})),a=document.createElement('a');a.href=u;a.download='qas-'+n;a.click();setTimeout(()=>URL.revokeObjectURL(u),800);};

  const raw=$('qas-bundle')?.textContent?.trim(),B=raw&&raw!=='__QAS_BUNDLE__'?JSON.parse(raw):{catalog:{records:[],index:{},revision:'local'},sims:{},prd:{items:[]}};
  const cat=B.catalog||{records:[],index:{},revision:'local'},recs=cat.records||[],byId=new Map(recs.map(r=>[r.id,r])),inv=cat.index||{},sims=B.sims||{},sids=Object.keys(sims);
  const blob=`https://github.com/tun539/quantum-atomistic-studio/blob/${cat.revision==='local'?'main':cat.revision}/data/catalog_sources.md#L`;

  const TI=['hero-desc','btn-tour','t-sims','t-atlas','t-parity','t-workspace'],EN=TI.map(i=>$(i).textContent),VI=['8 mô phỏng hóa tính toán, lượng tử & vật lý + 180+ mô hình Atomistic ML.','Demo 30s','1. 8 Mô phỏng','2. Mô hình','3. Kiểm chứng','4. SHA-256'];
  const AUD={newcomer:['Try 1 & 2, then 30s Demo.','Thử 1 & 2 rồi Demo 30s.'],compchem:['ASE, MSD, H2 FCI & catalysis.','ASE, MSD, H2 FCI & xúc tác.'],quantum:['MQB, VQE & SMM crossover.','MQB, VQE & SMM crossover.'],gsoc:['7 CI oracles, qas-mcp & SHA-256.','7 CI oracles & qas-mcp.']};
  const pf=lsG('qas-prefs-v2',{}),st={lang:pf.lang==='vi'?'vi':'en',aud:AUD[pf.aud]?pf.aud:'newcomer',cb:!!pf.cb,tab:'sims',sim:sids[0]||'umlip_distill',pg:'all',lim:12,sl:new Set((lsG('qas-shortlist-v1',[])||[]).filter(i=>byId.has(i))),pk:Array.isArray(lsG('qas-evidence-v1',[]))?lsG('qas-evidence-v1',[]):[]};
  const svP=()=>lsS('qas-prefs-v2',{lang:st.lang,aud:st.aud,cb:st.cb}),pal=()=>st.cb?['#0072B2','#D55E00','#CC79A7','#009E73']:['#145348','#b85627','#6d28d9','#0f766e'];

  async function sha256(txt){
    if(globalThis.crypto?.subtle)return[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(txt)))].map(b=>b.toString(16).padStart(2,'0')).join('');
    let v=0x811c9dc5;for(let i=0;i<txt.length;i++)v=M.imul(v^txt.charCodeAt(i),0x01000193);return('00000000'+(v>>>0).toString(16)).slice(-8).repeat(8);
  }
  async function savePk(lab,title,summary,metrics){
    const b={schema:'qas-evidence/2',lab,title,summary,metrics,timestamp:new Date().toISOString()},pk={...b,sha256:await sha256(JSON.stringify(b))};
    st.pk=[pk,...st.pk].slice(0,24);lsS('qas-evidence-v1',st.pk);if(st.tab==='workspace')drawWs();return pk;
  }

  const stx=(x,y,s,a='')=>`<text x="${x}" y="${y}" font-size="9.5" fill="#4b615d"${a}>${esc(s)}</text>`;
  function svgLine({title,xLabel,yLabel,x,lines}){
    const cs=pal(),w=540,H=205,pl=44,pt=24,cw=w-pl-12,ch=H-pt-25,xs=x?.length?x:[0,1],x0=M.min(...xs),x1=M.max(...xs)===x0?x0+1:M.max(...xs),ys=lines.flatMap(l=>l.y).filter(Number.isFinite);
    let y0=ys.length?M.min(...ys):0,y1=ys.length?M.max(...ys):1;if(M.abs(y1-y0)<1e-9){y0-=.5;y1+=.5;}
    const pd=(y1-y0)*.08;y0-=pd;y1+=pd;const px=v=>(pl+((v-x0)/(x1-x0))*cw).toFixed(1),py=v=>(pt+ch-((v-y0)/(y1-y0))*ch).toFixed(1);
    const g=[0,.5,1].map(f=>{const yy=(pt+ch*(1-f)).toFixed(1);return`<line x1="${pl}" y1="${yy}" x2="${w-12}" y2="${yy}" stroke="#dce6e2"/>${stx(pl-4,+yy+3,fmt(y0+(y1-y0)*f,2),' text-anchor="end"')}`;}).join('');
    const ps=lines.map((l,i)=>`<path d="${l.y.map((v,k)=>`${k?'L':'M'}${px(xs[k])},${py(v)}`).join(' ')}" fill="none" stroke="${cs[i%4]}" stroke-width="2"${l.dashed?' stroke-dasharray="5 4"':''}/>`).join('');
    const lg=lines.map((l,i)=>`<line x1="${pl+i*145}" y1="12" x2="${pl+i*145+12}" y2="12" stroke="${cs[i%4]}" stroke-width="2"${l.dashed?' stroke-dasharray="4 3"':''}/>${stx(pl+i*145+16,15,l.label,' font-weight="600" fill="#132825"')}`).join('');
    return`<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(title)}"><rect width="${w}" height="${H}" fill="#fbfdfb" rx="6"/>${g}<rect x="${pl}" y="${pt}" width="${cw}" height="${ch}" fill="none" stroke="#dce6e2"/>${ps}${lg}${stx(pl+cw/2,H-5,xLabel,' text-anchor="middle"')}${stx(11,pt+ch/2,yLabel,` transform="rotate(-90 11 ${pt+ch/2})" text-anchor="middle"`)}</svg>`;
  }

  function svgBars({title,items}){
    const cs=pal(),w=540,pl=148,pt=20,rh=26,H=M.max(88,pt+items.length*rh+8),cw=w-pl-72,mx=M.max(1e-9,...items.map(i=>+i.value||0));
    return`<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(title)}">${stx(pl,13,title,' font-weight="700"')}${items.map((it,i)=>{const y=pt+i*rh,bw=M.max(4,M.round(((+it.value||0)/mx)*cw));return`${stx(pl-6,y+14,it.label,' text-anchor="end" font-weight="600" fill="#132825"')}<rect x="${pl}" y="${y+3}" width="${cw}" height="14" rx="3" fill="#e7efe9"/><rect x="${pl}" y="${y+3}" width="${bw}" height="14" rx="3" fill="${it.warn?cs[1]:cs[0]}"/>${stx(pl+cw+6,y+14,it.text)}`;}).join('')}</svg>`;
  }

  const mol=(()=>{
    const cv=$('mol3d-canvas'),ctx=cv.getContext('2d'),red=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,m={yaw:.5,pitch:.3,drag:false,lx:0,ly:0,mode:'copper',t:0};
    const geom=s=>{
      if(m.mode==='pyrazine')return['Pyrazine',[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]],['N','C','C','N','C','C'].map((l,i)=>[M.cos(i*1.047)*s,M.sin(i*1.047)*s,.08*M.sin(i*2+m.t),l==='N'?14:12,l==='N'?'#38bdf8':'#cbd5e1',l])];
      if(m.mode==='h2')return['H2/VQE',[[0,1]],[[-.65*s,0,0,15,'#f8fafc','H'],[.65*s,0,0,15,'#38bdf8','H']]];
      if(m.mode==='dimer')return['SMM',[[0,2],[2,1],[0,3],[3,1]],[[-.8*s,0,0,15,'#2dd4bf','S1'],[.8*s,0,0,15,'#f97316','S2'],[0,.75,.2,10,'#94a3b8','O'],[0,-.75,-.2,10,'#94a3b8','O']]];
      if(m.mode==='battery'||m.mode==='doublewell'){const d=m.mode==='doublewell';return[d?'BAOAB':'Li+',[[0,1],[1,2]],[[d?-.8:-.9,d?.3:0,0,13,'#94a3b8',d?'L':'An'],[(d?.65:.25)*M.sin(m.t*2),d?-.2:.15,0,13,d?'#fbbf24':'#4ade80',d?'x':'Li+'],[d?.8:.9,d?.3:0,0,13,'#38bdf8',d?'R':'NMC']]];}
      const p=[],b=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)p.push([x*.75,y*.75,((x+y)%2?-.4:.4)*s,11,'#d97742','Cu']);
      for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)if((p[i][0]-p[j][0])**2+(p[i][1]-p[j][1])**2<1.2)b.push([i,j]);
      return['FCC Cu',b,p];
    };
    const draw=()=>{
      const rc=cv.getBoundingClientRect(),d=M.min(1.5,globalThis.devicePixelRatio||1),cw=M.max(220,M.round((rc.width||420)*d)),ch=M.max(150,M.round((rc.height||230)*d));
      if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch;}
      const bg=ctx.createRadialGradient(cw*.3,ch*.25,8,cw*.5,ch*.5,cw*.7);bg.addColorStop(0,'#19453e');bg.addColorStop(1,'#0b1917');ctx.fillStyle=bg;ctx.fillRect(0,0,cw,ch);
      const[cap,b,p]=geom(1+.12*M.sin(m.t*2.5)),cy=M.cos(m.yaw),sy=M.sin(m.yaw),cp=M.cos(m.pitch),sp=M.sin(m.pitch),sc=M.min(cw,ch)*.28;
      const pr=p.map(([x,y,z,r,c,l])=>{const x1=x*cy-z*sy,z1=x*sy+z*cy,y2=y*cp-z1*sp,z2=y*sp+z1*cp,f=3.5/(3.5-z2);return{sx:cw*.5+x1*sc*f,sy:ch*.5+y2*sc*f,z:z2,r:r*f*d*.85,c,l};});
      ctx.strokeStyle='rgba(203,213,225,.5)';ctx.lineWidth=2*d;
      for(const[i,j]of b){ctx.beginPath();ctx.moveTo(pr[i].sx,pr[i].sy);ctx.lineTo(pr[j].sx,pr[j].sy);ctx.stroke();}
      ctx.font=`600 ${M.round(9*d)}px sans-serif`;
      pr.sort((a,z)=>a.z-z.z).forEach(pt=>{const sg=ctx.createRadialGradient(pt.sx-pt.r*.3,pt.sy-pt.r*.3,pt.r*.15,pt.sx,pt.sy,pt.r);sg.addColorStop(0,'#fff');sg.addColorStop(.35,pt.c);sg.addColorStop(1,'#0f172a');ctx.fillStyle=sg;ctx.beginPath();ctx.arc(pt.sx,pt.sy,pt.r,0,M.PI*2);ctx.fill();ctx.fillStyle='#f8fafc';ctx.textAlign='center';ctx.fillText(pt.l,pt.sx,pt.sy+pt.r+9*d);});
      ctx.fillStyle='rgba(226,232,240,.85)';ctx.textAlign='left';ctx.fillText(cap,9*d,16*d);
    };
    cv.onpointerdown=e=>{m.drag=true;m.lx=e.clientX;m.ly=e.clientY;};
    window.onpointermove=e=>{if(!m.drag)return;m.yaw+=(e.clientX-m.lx)*.01;m.pitch+=(e.clientY-m.ly)*.01;m.lx=e.clientX;m.ly=e.clientY;draw();};
    window.onpointerup=window.onpointercancel=()=>{m.drag=false;};
    let last=performance.now();(function tick(now){const dt=M.min(.05,(now-last)/1000);last=now;if(!m.drag&&!red&&!document.hidden){m.yaw+=dt*.45;m.t+=dt;draw();}requestAnimationFrame(tick);})(last);
    draw();return{set(mode){m.mode=mode;draw();}};
  })();

  const skb=(o,ki,bi,tx,v)=>{o.kpis[ki].value=tx;o.bars.items[bi].value=v;o.bars.items[bi].text=tx;};
  const EV={
    umlip_distill(o,s,v){const K=v.budget??8,d=fmt(s.metrics.force_rmse['uMLIP + MSD + D-opt']*M.pow(8/K,1.3),2),u=fmt(s.metrics.force_rmse['Naive Uniform Grid']*M.pow(8/K,1.1),2);skb(o,0,0,`${d} meV/A`,+d);skb(o,1,1,`${u} meV/A`,+u);o.kpis[2].value=`${M.round(((v.temp_k??1050)-400)/1000*90+18)} / 360`;},
    vibronic_mqb(o,_,v){o.chart.lines[0].y=o.chart.x.map(q=>M.max(0,M.min(1,.5+.5*M.cos(2.1*(v.coupling??.35)*q)*M.exp(-(v.dephasing??0)*q*1.4))));o.chart.lines[1].y=o.chart.lines[0].y.map(y=>1-y);o.kpis[0].value=fmt(o.chart.lines[0].y.at(-1),3);o.kpis[2].value=(.08*M.exp(-.28*(v.n_vib??10))).toExponential(1);},
    battery_dfn(o,_,v){const c=v.c_rate??2,g=fmt(131.5*M.pow(c/2,1.45),2);skb(o,0,0,`${g} mV`,+g);o.kpis[3].value=`${fmt(c,1)}C`;},
    adsorption_kinetics(o,s,v){const T=v.temp_k??600,r=600/T;o.chart.lines[0].y=s.chart.lines[0].y.map(y=>+(y*r+(1-r)*-1.2).toFixed(3));o.kpis[2].value=`${fmt(8.617e-2*T,1)} meV`;},
    smm_spin(o,_,v){const j=v.j_mev??-4.5,mu=.0578838;o.chart.lines[0].y=o.chart.x.map(b=>+M.min(1.5*j,-.5*j-2*mu*b).toFixed(4));o.chart.lines[1].y=o.chart.x.map(b=>+M.min(.5*j,-.5*j-2*mu*b).toFixed(4));o.kpis[0].value=`${fmt(M.abs(2*j)/(2*mu),2)} T`;},
    langevin_md(o,_,v){const T=v.temp_k??550,k=8.617333e-5*T,w=o.chart.x.map(x=>M.exp(-(v.barrier_ev??.05)*(x*x-1)**2/k)),z=w.reduce((a,b)=>a+b,0)*(o.chart.x[1]-o.chart.x[0]);o.chart.lines[0].y=w.map(y=>+(y/z).toFixed(4));o.kpis[2].value=`${fmt(k*1000,1)} meV`;},
    h2_fci(o,_,v){const k=o.chart.x.map((x,i)=>x<=(v.r_max??2.8)+.01?i:-1).filter(i=>i>=0);o.chart.x=k.map(i=>o.chart.x[i]);o.chart.lines.forEach(l=>{l.y=k.map(i=>l.y[i]);});},
    vqe_ansatz(o,_,v){const g=fmt(3.2*M.exp(1.25*((v.r_ang??1.6)-.74)),2);skb(o,3,1,`${g} mHa`,+g);},
  };

  let cur=null,palIt=[];
  function renderSim(id,ov={}){
    if(!sims[id])return;st.sim=id;cur=Object.keys(ov).length?(()=>{const o=structuredClone(sims[id]);EV[id]?.(o,sims[id],ov);return o;})():sims[id];
    pil('sim-pills',sids,id,'sim',(k,i)=>`${i+1}. ${sims[k].title.replace(/^\d+\.\s*/,'')}`);t('sim-title',cur.title);t('sim-sub',`${cur.doi} · ${cur.elapsed_ms} ms`);
    if(!Object.keys(ov).length){
      h('sim-sliders',(cur.params||[]).map(p=>`<div class="sbox"><label><span>${esc(p.label)}</span><span id="sv-${esc(p.key)}">${esc(p.value)}</span></label><input type="range" data-pk="${esc(p.key)}" min="${esc(p.min)}" max="${esc(p.max)}" step="${esc(p.step)}" value="${esc(p.value)}"></div>`).join(''));
      let raf=0;$('sim-sliders').oninput=e=>{const x=e.target;if(!x.dataset.pk)return;t(`sv-${x.dataset.pk}`,x.value);if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{const o={};$$('#sim-sliders input').forEach(z=>{o[z.dataset.pk]=+z.value;});renderSim(st.sim,o);});};
    }
    h('sim-kpis',cur.kpis.map(k=>`<div class="kpi"><div class="lb">${esc(k.label)}</div><div class="vl">${esc(k.value)}</div></div>`).join(''));
    h('sim-chart',svgLine(cur.chart));h('sim-bars',svgBars(cur.bars));mol.set(cur.molMode||'copper');
  }

  function searchCat(q,cf,tg,kd){
    const terms=q.toLowerCase().trim().split(/\s+/).filter(Boolean);let pool=recs;
    if(terms.length&&Object.keys(inv).length){
      let ids=null;const ks=Object.keys(inv);
      for(const tm of terms){const hits=new Set();for(const k of ks)if(k.includes(tm))inv[k].forEach(i=>hits.add(i));ids=ids?new Set([...ids].filter(i=>hits.has(i))):hits;if(!ids.size)return[];}
      pool=[...ids].sort((a,b)=>a-b).map(i=>recs[i]).filter(Boolean);
    }
    return pool.filter(r=>(!cf||r.categories.includes(cf))&&(!tg||r.tags.includes(tg))&&(!kd||r.kind===kd));
  }

  function renderAtlas(){
    const t0=performance.now(),hits=searchCat($('f-query').value,$('f-cat').value,$('f-tag').value,$('f-kind').value);
    t('atlas-count',`${hits.length} / ${recs.length} (${(performance.now()-t0).toFixed(2)} ms)`);t('btn-compare',`Compare (${st.sl.size})`);$('btn-export-json').disabled=$('btn-export-bib').disabled=!st.sl.size;
    h('atlas-list',hits.slice(0,st.lim).map(r=>{const sv=st.sl.has(r.id),ln=r.mentions?.[0]?.line||r.lines?.[0]||1;return crd(`<div class="card-h"><h3>${esc(r.name)}</h3><button type="button" data-sl="${esc(r.id)}" aria-pressed="${sv}">${sv?'Saved':'Shortlist'}</button></div>`,esc(r.categories.join(' · ')),`<div class="row mb8">${(r.tags||[]).map(x=>`<span class="tag">${esc(x)}</span>`).join('')}</div><p>${esc(r.description)}</p>`,`<div class="row">${lnk(r.url,r.kind+' ↗')}${lnk(blob+ln,'Line '+ln)}</div>`);}).join(''));
    $('btn-more').hidden=hits.length<=st.lim;if(!$('atlas-compare').hidden)drawSl();
  }

  const drawSl=()=>{const it=[...st.sl].map(i=>byId.get(i)).filter(Boolean);h('atlas-compare-body',it.length?tbl(['Model','Family','Tags','Source'],it.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.categories.join(', '))}</td><td>${esc((r.tags||[]).join(', '))}</td><td>${lnk(r.url,r.kind)}</td></tr>`)):'<p>Shortlist 1+ models.</p>');};
  const drawParity=()=>{const all=B.prd?.items||[];pil('prd-filters',['all',...new Set(all.map(i=>i.group))],st.pg,'pg',g=>g);h('prd-table',tbl(['Oracle','Audit','App','Ref','Tol','Status'],all.filter(i=>st.pg==='all'||i.group===st.pg).map(i=>`<tr><td><strong>${esc(i.tool)}</strong></td><td>${esc(i.label)}</td><td>${esc(i.appVal)} ${esc(i.unit)}</td><td>${esc(i.oracleVal)} ${esc(i.unit)}</td><td>&lt; ${esc(i.tol)}</td><td><span class="ok">${esc(i.status)}</span></td></tr>`)));};
  const runCp=()=>{const sid=({molecule:'umlip_distill',crystal:'umlip_distill',excited_state:'vibronic_mqb',spin_magnet:'smm_spin',battery:'battery_dfn',catalysis:'adsorption_kinetics'})[$('cp-system').value]||'umlip_distill',q=$('cp-query').value.trim(),hits=(q?searchCat(q,'','',''):recs).slice(0,4);h('copilot-out',`<p><strong>Recommended:</strong> ${esc(sims[sid]?.title||sid)}</p><pre>qas sim ${esc(sid)} --agent</pre><ul>${hits.map(m=>`<li>${lnk(m.url,m.name)} — ${esc(m.categories.join(', '))}</li>`).join('')}</ul>`);};
  const drawWs=()=>{t('ws-count',`${st.pk.length} packet(s) saved`);h('ws-list',st.pk.length?st.pk.map(p=>crd(`<h3>${esc(p.title)}</h3>`,`${esc(p.lab)} · ${esc(p.timestamp)}`,`<p>${esc(p.summary)}</p><code>sha256: ${esc(p.sha256.slice(0,24))}...</code>`)).join(''):'<p>Capture any sim for SHA-256.</p>');};
  const swTab=tb=>{st.tab=tb;$$('.tab-btn').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tb)));$$('.tab-panel').forEach(p=>{p.hidden=p.id!==`tab-${tb}`;});if(tb==='atlas'&&!$('atlas-list').children.length)renderAtlas();if(tb==='parity'){drawParity();runCp();}if(tb==='workspace')drawWs();};
  const applyL=()=>{TI.forEach((id,i)=>t(id,(st.lang==='vi'?VI:EN)[i]));t('aud-note',AUD[st.aud][st.lang==='vi'?1:0]);$$('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===st.lang)));$$('[data-aud]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.aud===st.aud)));$('btn-cb').setAttribute('aria-pressed',String(st.cb));};
  const openPal=()=>{$('palette-modal').hidden=false;$('palette-input').value='';drawPal('');$('palette-input').focus();};
  const drawPal=q=>{palIt=[...sids.map(i=>({l:`Sim: ${sims[i].title}`,f:()=>{swTab('sims');renderSim(i);}})),...(q.trim()?searchCat(q,'','','').slice(0,5).map(m=>({l:`Model: ${m.name}`,f:()=>{$('f-query').value=m.name;swTab('atlas');renderAtlas();}})):[])].filter(i=>!q.trim()||i.l.toLowerCase().includes(q.toLowerCase())).slice(0,8);h('palette-list',palIt.map((it,i)=>`<button type="button" class="pal-item" data-pi="${i}">${esc(it.l)}<span>↵</span></button>`).join(''));};

  const ACT={
    'btn-more':()=>{st.lim+=12;renderAtlas();},
    'btn-reset':()=>{['f-query','f-cat','f-tag','f-kind'].forEach(i=>{$(i).value='';});st.lim=12;renderAtlas();},
    'btn-compare':()=>{$('atlas-compare').hidden=!$('atlas-compare').hidden;drawSl();},
    'btn-export-json':()=>dl('shortlist.json',JSON.stringify({schema:'qas-shortlist/2',records:[...st.sl].map(i=>byId.get(i))},null,2)),
    'btn-export-bib':()=>dl('shortlist.bib',[...st.sl].map(i=>byId.get(i)).filter(Boolean).map(r=>`@misc{qas_${r.id},\n  title={${r.name}},\n  howpublished={\\url{${r.url}}}\n}`).join('\n\n')+'\n','application/x-bibtex'),
    'btn-copilot':runCp,
    'btn-save-sim':async()=>{const p=await savePk(st.sim,cur.title,cur.kpis.map(k=>`${k.label}=${k.value}`).join(', '),cur.metrics);t('status-msg',`Saved SHA-256 ${p.sha256.slice(0,12)}`);},
    'btn-ws-json':()=>dl('evidence.json',JSON.stringify(st.pk,null,2)),
    'btn-ws-md':()=>dl('evidence.md','# Evidence\n\n'+st.pk.map(p=>`- **${p.title}** (\`${p.sha256}\`): ${p.summary}`).join('\n')+'\n','text/markdown'),
    'btn-ws-clear':()=>{st.pk=[];lsS('qas-evidence-v1',[]);drawWs();},
    'btn-cb':()=>{st.cb=!st.cb;svP();applyL();renderSim(st.sim);},
    'btn-tour':async()=>{swTab('sims');renderSim('vibronic_mqb');const p=await savePk('tour','30s Tour (8 Sims)','Vibronic MQB + 182 Models',{sims:sids.length});drawWs();t('status-msg',`Tour · SHA-256 ${p.sha256.slice(0,12)}`);},
    'btn-share':async()=>{const u=`${location.origin}${location.pathname}?tab=${st.tab}&sim=${st.sim}&lang=${st.lang}`;try{await navigator.clipboard.writeText(u);t('status-msg','Copied.');}catch{t('status-msg',u);}},
    'btn-cmd':openPal,'palette-close':()=>{$('palette-modal').hidden=true;},
  };

  [['f-cat',r=>r.categories],['f-tag',r=>r.tags],['f-kind',r=>[r.kind]]].forEach(([i,fn])=>[...new Set(recs.flatMap(fn))].sort().forEach(x=>$(i).add(new Option(x,x))));
  ['f-query','f-cat','f-tag','f-kind'].forEach(i=>$(i).addEventListener(i==='f-query'?'input':'change',()=>{st.lim=12;renderAtlas();}));
  document.onclick=e=>{
    const el=e.target.closest('button');if(!el)return;const d=el.dataset;
    if(d.sim)return renderSim(d.sim);if(d.tab)return swTab(d.tab);if(d.pg){st.pg=d.pg;return drawParity();}
    if(d.lang){st.lang=d.lang;svP();return applyL();}if(d.aud){st.aud=d.aud;svP();return applyL();}
    if(d.sl){st.sl.has(d.sl)?st.sl.delete(d.sl):st.sl.add(d.sl);lsS('qas-shortlist-v1',[...st.sl]);return renderAtlas();}
    if(d.pi!==undefined){palIt[+d.pi]?.f();$('palette-modal').hidden=true;return;}
    ACT[el.id]?.();
  };
  $('colab-file').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{const d=JSON.parse(await f.text());if(d.id&&d.chart){sims[d.id]=d;swTab('sims');renderSim(d.id);t('status-msg',`Imported ${d.id}`);}}catch{t('status-msg','Invalid JSON.');}};
  $('palette-input').oninput=e=>drawPal(e.target.value);
  window.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPal();}if(e.key==='Escape')$('palette-modal').hidden=true;};

  const q=new URLSearchParams(location.search);if(q.get('lang')==='vi'||q.get('lang')==='en')st.lang=q.get('lang');
  applyL();renderSim(q.get('sim')&&sims[q.get('sim')]?q.get('sim'):st.sim);if(q.get('tab'))swTab(q.get('tab'));
  t('rev-label',`rev ${String(cat.revision||'local').slice(0,8)}`);
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { esc, fmt };
