import {catalog,readSample} from './catalog.js'

export function metrics(m,l){
  const crop=m.shape.reduce((v,n,i)=>v*n*m.spacing[i],1)
  return [100*l.volume/crop,l.area*1000/crop,l.area*1000/l.volume,...l.sensitivityPct]
}
const labels=['Volume fraction · %','Capped area / crop volume · µm⁻¹','Capped area / class volume · µm⁻¹','Eroded fraction · %','Dilated fraction · %']
const fmt=n=>Number(n.toPrecision(4)).toString()
export async function compare(dialog,download,colors){
  dialog('<h2>Reading sample measurements…</h2>')
  const root=document.querySelector('#content')
  const entries=Object.entries(catalog)
  const results=await Promise.allSettled(entries.map(([key])=>readSample(key)))
  const samples=results.map(r=>r.value)
  if(!document.querySelector('dialog').open||!root.querySelector('h2')?.textContent.includes('Reading sample'))return
  if(samples.some(m=>!m)){
    root.innerHTML='<h2>Comparison unavailable</h2><p>Missing measurements for '+entries.filter((_,i)=>!samples[i]).map(([,v])=>v[0]).join(', ')+'.</p><button id="again" class="solid">Retry</button>'
    root.querySelector('#again').onclick=()=>compare(dialog,download,colors)
    return
  }
  const classes=new Map(samples.flatMap(m=>m.layers.map(l=>[l.id,l.name])))
  const common=[...classes].filter(([id])=>samples.every(m=>m.layers.some(l=>l.id===id)))
  root.innerHTML=`<small>COMPARATIVE ATLAS &nbsp; / &nbsp; ${samples.length} CROPS</small><h1>Geometry across samples</h1>
    <div class="row settings"><select id="measure" aria-label="Metric">${common.map(([id,name])=>`<option value="${id}">${name} · all metrics</option>`).join('')}${labels.map((l,i)=>`<option value="${i}">${l}</option>`).join('')}</select>
    <button id="compareCSV">↓ CSV</button></div>
    <div class="matrix" style="--columns:${samples.length}">
    <div class="axis">XY<br>midplane</div>
    ${entries.map(([key,[name]],i)=>`<a href="?sample=${key}"><img alt="Central EM slice" src="./data/${key}/mid.png">${name} ↗<em>#${samples[i].meta.crop} · ${samples[i].spacing[0]} nm</em></a>`).join('')}
    <div id="values"></div></div>
    <p id="legend"></p><p>One selected region per sample. Grid pitch is shown above. EM thumbnails fit each frame independently. Different tissues, processing, annotation coverage and crop truncation preclude population inference. ER and nuclear envelope can overlap. A dash means no included mask.</p>
    <p>Erosion and dilation move a mask by one grid step using six face neighbors, clipped to the crop. These sensitivity checks are not statistical confidence intervals. Area includes crop-face caps.</p>
    <details><summary>Data credits & processing</summary>${samples.map(m=>`<p>${m.meta.attribution} Native EM ${m.meta.emSpacingNm} nm. ${m.meta.emResampling||''}</p>`).join('')}</details>`
  const select=root.querySelector('#measure')
  select.onchange=()=>{
    const j=+select.value
    if(Number.isNaN(j)){
      const id=select.value
      const series=samples.map(m=>metrics(m,m.layers.find(l=>l.id===id)))
      root.querySelector('#values').innerHTML=labels.map((label,i)=>{
        const max=Math.max(...series.map(s=>s[i]))
        return `<div class="axis">${label}</div>${series.map(v=>`<div class="bar" style="--c:${colors[id]};--v:${max?100*v[i]/max:0}%">${fmt(v[i])}</div>`).join('')}`
      }).join('')
      root.querySelector('#legend').textContent='Each row starts at zero and scales to its own maximum. Only shared classes have an all-metrics view.'
      return
    }
    const rows=Array.from(classes,([id,name])=>({id,name,values:samples.map(m=>{
      const layer=m.layers.find(l=>l.id===id)
      return layer?metrics(m,layer)[j]:null
    })}))
    const max=Math.max(...rows.flatMap(r=>r.values))
    root.querySelector('#values').innerHTML=rows.map(({id,name,values})=>`<div class="axis" title="${name}">${name}</div>${values.map(v=>`<div class="bar" style="--c:${colors[id]};--v:${max?100*v/max:0}%">${v===null?'—':fmt(v)}</div>`).join('')}`).join('')
    root.querySelector('#legend').textContent='Shared scale from 0 to '+fmt(max)+' · '+labels[j]+'.'
  }
  select.onchange()
  root.querySelector('#compareCSV').onclick=()=>download(['sample,crop,label_nm,class,fraction_pct,area_per_crop_um_inv,area_per_class_um_inv,eroded_pct,dilated_pct,attribution',...samples.flatMap(m=>m.layers.map(l=>[m.meta.collection,m.meta.crop,m.spacing[0],l.id,...metrics(m,l),JSON.stringify(m.meta.attribution)].join(',')))].join('\n'),'text/csv','csv','comparison')
}
