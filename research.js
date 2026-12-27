const $=s=>document.querySelector(s)
const short=n=>Number(n.toPrecision(4))
const options=m=>m.layers.map(l=>`<option value="${l.id}">${l.name}</option>`).join('')
function plot(data,at,color='var(--mint)'){
  const max=Math.max(1,...data)
  const x=i=>300*i/(data.length-1)
  const y=v=>66-60*v/max
  const curve=data.map((v,i)=>x(i)+','+y(v)).join(' ')
  return `<svg class="curve" viewBox="0 0 300 72" aria-hidden="true"><polygon points="0,66 ${curve} 300,66" fill="${color}" opacity=".12"/><polyline points="${curve}" fill="none" stroke="${color}" stroke-width="1.6"/><path d="M${x(at)},0v70" stroke="#fff8"/><circle r="3" cx="${x(at)}" cy="${y(data[at])}" fill="white"/></svg>`
}
export function sensitivity(m,t){
  const n=Array.from({length:101},(_,i)=>m.pairs.filter(p=>p.min<=i).length)
  return `<div class="row"><small>PAIR COUNT</small><output>${n[t]} / ${m.pairs.length}</output></div>${plot(n,t)}<div class="row"><label>0 nm</label><label>100 nm</label></div>`
}
export function directed(m,t){
  const size=Object.fromEntries(m.layers.map(l=>[l.id,l.boundary]))
  return m.pairs.flatMap(p=>[[p.a,p.b,p.counts],[p.b,p.a,p.reverse]].map(([a,b,c])=>({
    a,b,min:p.min,n:c[t],total:size[a],pct:100*c[t]/size[a],
    below:100*c[Math.max(0,t-4)]/size[a],above:100*c[Math.min(100,t+4)]/size[a]
  })))
}
export function matrix(m,state,dialog,download,graph){
  dialog(`<small>PROXIMITY / FULL CROP</small><h1>Spatial matrix</h1>
  <div class="row"><label for="mt">Boundary threshold</label><output id="mtValue"></output></div>
  <input type="range" id="mt" max="100" value="${state.threshold}">
  <div class="filters"><select aria-label="Source class" id="origin"><option value="">All sources</option>${options(m)}</select>
  <select aria-label="Sort pairs" id="order"><option value="min">Nearest first</option><option value="pct">Largest fraction</option><option value="n">Most centers</option></select>
  <label><input id="matched" type="checkbox"> In range</label><button class="solid" id="matrixCSV">↓ CSV</button></div>
  <p id="explain"></p><div id="spatial"></div><p>Each row counts source (A) boundary voxel centers within the threshold of target (B) boundary centers. Reversing direction changes the denominator. Hidden classes remain included. Shared boundaries can give zero distance. Geometry alone cannot establish interactions.</p>`,true)
  let rows
  function draw(){
    const t=+$('#mt').value
    $('#threshold').value=t
    graph()
    $('#mt').style.setProperty('--pct',t+'%')
    $('#mtValue').textContent=t+' nm'
    const order=$('#order').value
    rows=directed(m,t).filter(r=>(!$('#origin').value||r.a===$('#origin').value)&&(!$('#matched').checked||r.n))
      .sort((a,b)=>order==='min'?a.min-b.min:b[order]-a[order])
    $('#explain').textContent=rows.length+' directed pairs · fraction of A near B at three thresholds'
    $('#spatial').innerHTML=`<table><thead><tr><th>A → B</th><th>Min nm</th><th>${Math.max(0,t-4)} nm</th><th class="accent">${t} nm</th><th>${Math.min(100,t+4)} nm</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.a} → ${r.b}</td><td>${short(r.min)}</td><td>${short(r.below)}%</td><td class="accent" style="background:linear-gradient(90deg,#1c4e4b ${r.pct}%,transparent 0)">${short(r.pct)}%</td><td>${short(r.above)}%</td></tr>`).join('')}</tbody></table>`
    $('#matrixCSV').disabled=!rows.length
  }
  for(const s of ['#mt','#origin','#order','#matched'])$(s).oninput=draw
  $('#matrixCSV').onclick=()=>download(['source,target,min_nm,threshold_nm,near_count,source_boundary_count,percent,low_nm,low_percent,high_nm,high_percent,attribution',...rows.map(r=>[r.a,r.b,r.min,state.threshold,r.n,r.total,r.pct,Math.max(0,state.threshold-4),r.below,Math.min(100,state.threshold+4),r.above,JSON.stringify(m.meta.attribution)].join(','))].join('\n'),'text/csv','csv','matrix-'+(m.meta.crop||'demo'))
  draw()
}
export function distribution(m,colors,z,jump,download){
  const root=$('#distribution')
  if(!m.layers[0].distribution)return
  root.innerHTML=`<h2>Connected regions</h2><select id="region" aria-label="Region class">${options(m)}</select><div id="hist"></div><button id="regionsCSV">↓ Depth profile CSV</button>`
  const draw=()=>{
    const l=m.layers.find(l=>l.id===$('#region').value)
    const d=l.distribution, c=colors[l.id], peak=d.depthVoxels.indexOf(Math.max(...d.depthVoxels))
    const labels=['< 1k','1k–10k','10k–100k','100k–1M','1M–10M','≥ 10M']
    $('#hist').innerHTML=`<p>${d.components} connected · ${d.clipped} touch the crop edge<br>Median ${short(d.quartilesNm3[1])} nm³</p><small>REGION VOLUME · NM³</small>
    ${d.bins.map((n,i)=>`<div class="bin"><span>${labels[i]}</span><i style="width:${100*n/Math.max(...d.bins)}%;background:${c}"></i><b>${n}</b></div>`).join('')}
    <p>Face-connected voxels may merge or split biological objects. Bins include the lower limit.</p>
    <small>VOXELS PER XY SLICE</small>${plot(d.depthVoxels,z,c)}<div class="row"><label>Z 0</label><label>Z ${d.depthVoxels.length-1}</label></div>
    <button id="peak" class="solid">Inspect peak · Z ${peak} →</button>`
    $('#peak').onclick=()=>jump(peak,l.id)
    $('#regionsCSV').onclick=()=>download(['class,z_index,z_nm,voxels,area_nm2,attribution',...d.depthVoxels.map((v,i)=>[l.id,i,i*m.spacing[0],v,v*m.spacing[1]*m.spacing[2],JSON.stringify(m.meta.attribution)].join(','))].join('\n'),'text/csv','csv','profile-'+m.meta.crop+'-'+l.id)
  }
  $('#region').onchange=draw
  draw()
}
