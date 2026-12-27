import {distribution,sensitivity,matrix} from './research.js'
import '@fontsource-variable/manrope/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import {createIcons,Box,Waypoints,ChartNoAxesColumn,Info,Download,Maximize,Scan,Layers2,Slice,ScanLine,Expand,Layers,X,Eye,EyeOff,Focus} from 'lucide'
import {compare} from './compare.js'
import {catalog,readSample,provenance} from './catalog.js'
import './finish.css'

const $=s=>document.querySelector(s)
const icons=()=>createIcons({icons:{Box,Waypoints,ChartNoAxesColumn,Info,Download,Maximize,Scan,Layers2,Slice,ScanLine,Expand,Layers,X,Eye,EyeOff,Focus}})
const sample=new URLSearchParams(location.search).get('sample')||'crop162'
const params=new URLSearchParams(location.search)
const home=document.body.classList.contains('home')
const demo=sample==='demo'
const base='./data/'+sample+'/'
const kidney=sample==='crop162'
const colors={lyso:'#f2c876',ld:'#eded77',golgi:'#ff8264',perox:'#ceeb7e',mito:'#61e0d1',er:'#ae96ff',mt:'#ffd487',pm:'#649deb',endo:'#ff9679',ves:'#ed85b7',ne:'#b1d985',knot:'#61e0d1',orbit:'#ae96ff',beads:'#ffd487',core:'#ff9679'}
const state={cursor:null,probing:false,heat:false,cut:false,plane:false,threshold:20,selected:null}
let manifest,scene,mode='atlas',ids
$('#logo').innerHTML=Array.from({length:6},(_,i)=>`<ellipse cx="21" cy="21" rx="${17-i*1.65}" ry="8" transform="rotate(${i*21-76} 21 21)"/>`).join('')
icons()
const update=()=>{
  if(!scene)return
  scene.update(state)
  $('#message').textContent=!state.visible.length?'All structures hidden':sample==='cos'&&state.cut&&state.z<163?'Mitochondria begin at Z 163. Move the slice forward.':''
}
const range=el=>el.style.setProperty('--pct',el.value/el.max*100+'%')
$('dialog').addEventListener('close',()=>{if(!$('dialog').open)$('#content').replaceChildren()})
function dialog(html,wide=false){
  $('dialog').classList.toggle('wide',wide||html.includes('Reading sample'))
  $('#content').innerHTML=html
  $('dialog').showModal()
}
function fail(message){
  $('#message').innerHTML=message+' <a href="">Retry</a>'
}
const chunks=new Map()
let revision=0,refreshOrtho=()=>{}
function slab(){
  $('#slab').hidden=demo
  if(demo||home)return
  const [x,y,z]=state.cursor||[100,100,state.z]
  const inside=(kidney?z:y)>=160
  const base='?view=errors&sample='+(kidney?'kidney':'cos')
  const exact=state.cursor&&inside
  const target=base+(exact?'&x='+x+'&y='+(kidney?y:y-160)+'&z='+(kidney?z-160:z):'')
  $('#review-nav').href=$('#review-link').href=target
  $('#review-link').textContent=exact?'Inspect this voxel ↗':'Inspect the test region ↗'
  $('#coverage').textContent=(kidney?'Z 160–199':'Y 160–199')+' in this crop. '+(exact?'The probe is inside the scored slab.':state.cursor?'The probe is outside the scored slab. Review opens at its center.':'Only this slab has model predictions.')
}
function chunk(key,size){
  if(!chunks.has(key)){
    chunks.set(key,fetch(base+key+'.bin',{signal:AbortSignal.timeout(15000)}).then(async r=>{
      const a=new Uint8Array(await r.arrayBuffer())
      if(!r.ok||a.length!==size)throw Error('Incomplete chunk')
      return a
    }).catch(e=>{chunks.delete(key);throw e}))
  }
  return chunks.get(key)
}
$('#contour').onclick=()=>{
  state.contour=!state.contour
  $('#contour').setAttribute('aria-pressed',state.contour)
  $('#contour').classList.toggle('active',state.contour)
  slice()
}

async function slice(){
  const current=++revision
  let z=state.z=Number($('#z').value)
  range($('#z'))
  $('#depth').textContent=z+' / '+$('#z').max+' · '+z*manifest.spacing[0]+' nm'
  if(state.cursor)state.cursor[2]=z
  position()
  slab()
  refreshOrtho()
  $('#reading').textContent=''
  update()
  const [d,h,w]=manifest.shape,start=z-z%16
  const ctx=$('#slice canvas').getContext('2d')
  $('#enlarge').disabled=true
  ctx.clearRect(0,0,w,h)
  $('#slice').removeAttribute('data-error')
  try{
    const size=w*h*Math.min(16,d-start)
    const [a,b]=await Promise.all([chunk('z'+start,size),(state.contour||state.cursor)&&manifest.maskBits?chunk('m'+start,size):null])
    if(current!==revision)return
    const palette=manifest.maskBits?.map(id=>state.visible.includes(id)?parseInt(colors[id].slice(1),16):null)
    if(state.cursor&&b){
      const [x,y]=state.cursor, k=(z-start)*h*w+y*w+x
      const labels=manifest.maskBits.filter((id,i)=>b[k]&(1<<i))
      $('#reading').textContent='Intensity '+a[k]+' / 255 · '+(labels.join(', ')||'No included label')
    }
    const image=ctx.createImageData(w,h)
    for(let i=0;i<w*h;i++){
      let v=a[(z-start)*w*h+i]
      image.data.set([v,v,v,255],4*i)
      if(!b||!state.contour)continue
      const k=(z-start)*w*h+i
      const inside=i%w&&i%w!==w-1&&i>=w&&i<w*(h-1)
      const border=b[k]&~(inside?b[k-1]&b[k+1]&b[k-w]&b[k+w]:0)
      if(!border)continue
      palette.forEach((rgb,j)=>{
        if(rgb!==null&&(border&(1<<j)))image.data.set([rgb>>16,(rgb>>8)&255,rgb&255,255],4*i)
      })
    }
    $('#enlarge').disabled=false
    ctx.putImageData(image,0,0)
  }catch{
    if(current===revision)$('#slice').dataset.error='Slice unavailable · move slider to retry'
  }
}
function geometry(){
  const c=$('#slice canvas'), [,h,w]=manifest.shape
  const pitch=Math.min(c.clientWidth/w,c.clientHeight/h)
  return {pitch,left:(c.clientWidth-w*pitch)/2,top:(c.clientHeight-h*pitch)/2}
}
function position(){
  $('#cursor').hidden=!state.cursor
  if(!state.cursor){$('#coords').textContent='Click an EM pixel to locate it in 3D.';return}
  const [x,y,z]=state.cursor
  const {left,top,pitch}=geometry()
  $('#cursor').style.left=left+(x+.5)*pitch+'px'
  $('#cursor').style.top=top+(y+.5)*pitch+'px'
  const [dz,dy,dx]=manifest.spacing
  $('#coords').textContent='X '+x*dx+' · Y '+y*dy+' · Z '+z*dz+' nm'
}
function probe(point){
  if(!manifest)return
  if(mode!=='atlas')change('atlas')
  state.cursor=point
  state.probing=!!point
  $('#probe').classList.toggle('active',state.probing)
  $('#probe').setAttribute('aria-pressed',state.probing)
  if(point)$('#z').value=point[2]
  slice()
}
$('#probe').onclick=()=>{if(manifest)probe(state.probing?null:[...manifest.shape.slice(1).reverse().map(n=>Math.floor(n/2)),state.z])}
$('#slice canvas').onclick=e=>{
  if(!manifest||$('#enlarge').disabled)return
  const {left,top,pitch}=geometry()
  const x=Math.floor((e.offsetX-left)/pitch),y=Math.floor((e.offsetY-top)/pitch)
  if(x>=0&&y>=0&&x<manifest.shape[2]&&y<manifest.shape[1])probe([x,y,state.z])
}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>scene?.preset(b.dataset.view)
function select(id){
  state.selected=state.selected===id?null:id
  state.visible=state.selected?[id]:ids.filter(i=>(!kidney||i!=='ne'))
  if(state.selected)scene?.focus(id)
  else scene?.reset()
  layers()
}
function layers(){
  const old=document.activeElement
  $('#layers').innerHTML=manifest.layers.map(({id,name})=>{
    const on=state.visible.includes(id)
    return `<div class="layer ${on?'':'off'}"><button data-id="${id}" aria-pressed="${state.selected===id}" title="Isolate and focus" class="${state.selected===id?'active':''}"><span class="dot" style="--c:${colors[id]}"></span>${name}</button><button data-toggle="${id}" aria-label="Toggle ${name}" aria-pressed="${on}"><i data-lucide="${on?'eye':'eye-off'}"></i></button></div>`
  }).join('')
  $('#overlap').textContent=!kidney?'Select a name to isolate its surface.':state.visible.includes('er')&&state.visible.includes('ne')?'ER and nuclear envelope share surfaces. Hide one to avoid flicker.':'ER includes the nuclear envelope. Select a name to isolate its surface.'
  icons()
  if(old?.dataset?.id)document.querySelector('[data-id="'+old.dataset.id+'"]')?.focus({preventScroll:true})
  if(old?.dataset?.toggle)document.querySelector('[data-toggle="'+old.dataset.toggle+'"]')?.focus({preventScroll:true})
  if(state.contour)slice()
  update()
}
$('#layers').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.id)return select(b.dataset.id)
  const id=b.dataset.toggle
  state.selected=null
  state.visible=state.visible.includes(id)?state.visible.filter(v=>v!==id):[...state.visible,id]
  layers()
}
$('#all').onclick=()=>{state.visible=[...ids];state.selected=null;layers();scene?.reset()}
for(const key of ['cut','plane']){
  const b=$('#'+key)
  b.onclick=()=>{
    b.classList.toggle('active',state[key]=!state[key])
    b.setAttribute('aria-pressed',state[key])
    update()
  }
}
$('#reset').onclick=()=>scene?.reset()
$('#full').onclick=()=>document.body.classList.toggle('expanded')
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('expanded')})
$('#enlarge').onclick=()=>{
  dialog('<h2>'+$('#kind').textContent+' · '+$('#depth').textContent+'</h2><canvas></canvas>')
  const src=$('#slice canvas'),dst=$('dialog canvas')
  dst.width=src.width;dst.height=src.height
  dst.getContext('2d').drawImage(src,0,0)
}
function graph(){
  const t=state.threshold=Number($('#threshold').value)
  range($('#threshold'))
  $('#sensitivity').innerHTML=sensitivity(manifest,t)
  $('#distance').textContent=t+' nm'
  const points=Object.fromEntries(ids.map((id,i)=>{
    const a=i*2*Math.PI/ids.length
    return [id,[150+111*Math.sin(a),96-72*Math.cos(a)]]
  }))
  const near=manifest.pairs.filter(p=>p.min<=t)
  $('#graph').innerHTML=`<svg class="graph" viewBox="0 0 300 192">${near.map(({a,b})=>`<line x1="${points[a][0]}" y1="${points[a][1]}" x2="${points[b][0]}" y2="${points[b][1]}" stroke="#72899f"/>`).join('')}${ids.map(id=>`<g transform="translate(${points[id]})"><circle r="19" fill="#13212b" stroke="${colors[id]}"/><text y="4" text-anchor="middle" font-size="11" fill="${colors[id]}">${id}</text></g>`).join('')}</svg>
  <h2>${near.length} of ${manifest.pairs.length} pairs within range</h2>
  <table><tr><th>Pair</th><th>Min nm</th><th>A → B %</th></tr>${near.map(p=>`<tr><td>${p.a} → ${p.b}</td><td>${p.min.toFixed(1)}</td><td>${(100*p.counts[t]/manifest.layers.find(l=>l.id===p.a).boundary).toFixed(2)}</td></tr>`).join('')}</table>`
  update()
}
function change(next){
  mode=next
  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode))
  state.heat=mode==='proximity'&&ids.length>1
  $('#analysis').innerHTML=state.heat?`<article><div class="row"><h2>Distance threshold</h2><output id="distance"></output></div><input id="threshold" aria-label="Distance threshold" type="range" max="100" value="${state.threshold}"><div class="gradient"></div><div class="row controls"><button id="heat" class="active" aria-pressed="true">Heatmap</button><button id="matrix">Spatial matrix ↗</button></div><div id="sensitivity"></div><p>Approximate surface map. Yellow at zero, orange at the limit. Nearest other class, including hidden layers. Geometry only, no inferred interactions. ${!kidney?"":"ER contains the nuclear envelope (ne), explaining zero distance."}</p><div id="graph"></div><p>Fraction of A boundary voxels near B. Distances use voxel centers across the full crop.</p></article>`:mode==='morphology'?`<article><h2>Morphology</h2><p>Full crop totals by class. ${!kidney?"":"ER includes ne. Do not sum overlapping volumes."} Surface area includes artificial caps at crop edges.</p><table><tr><th>Class</th><th>µm³</th><th>µm²</th></tr>${manifest.layers.map(l=>`<tr><td style="color:${colors[l.id]}">${l.id}</td><td>${(l.volume/1e9).toPrecision(4)}</td><td>${(l.area/1e6).toPrecision(4)}</td></tr>`).join('')}</table><div id="distribution"></div></article>`:''
  if(mode==='proximity'&&!state.heat)$('#analysis').innerHTML='<article><h2>Only one class included</h2><p>Pairwise distances need two classes. Other structures may exist outside the available annotations.</p><a href="?sample=crop162">Explore kidney proximity →</a></article>'
  if(state.heat){
    $('#threshold').oninput=graph
    $('#heat').onclick=()=>{
      state.heat=!state.heat
      $('#heat').classList.toggle('active',state.heat)
      $('#heat').setAttribute('aria-pressed',state.heat)
      update()
    }
    $('#matrix').onclick=()=>matrix(manifest,state,dialog,download,graph)
    graph()
  }
  if(mode==='morphology')distribution(manifest,colors,state.z,(z,id)=>{
    change('atlas')
    $('#z').value=z
    if(!state.plane)$('#plane').click()
    state.selected=null
    select(id)
    if(manifest.maskBits&&!state.contour)$('#contour').click()
    slice()
  },download)
  $('#ortho').hidden=mode!=='atlas'
  $('aside').scrollTop=0
  update()
}
function download(data,type,ext,name=sample){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}))
  a.download='nanoform-'+name+'.'+ext
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function init(){
  if(!demo&&!Object.hasOwn(catalog,sample))throw Error('Unknown sample')
  if(!home&&!demo){
    const initial=['x','y','z'].map(k=>params.has(k)?Number(params.get(k)):NaN)
    if(initial.every(n=>Number.isInteger(n)&&n>=0&&n<200))state.cursor=initial
    slab()
  }
  manifest=await readSample(sample)
  const {meta,shape,spacing}=manifest
  ids=manifest.layers.map(l=>l.id)
  state.visible=ids.filter(id=>(!kidney||id!=='ne'))
  $('#tag').textContent=demo?'SYNTHETIC TEST FIXTURE':catalog[sample][0].toUpperCase()+'   /   CROP '+meta.crop
  ids.forEach((id,i)=>colors[id]??=['#f99488','#d1ec88','#79b5ff','#e695ff'][i%4])
  $('#specimen').textContent=meta.synthetic?meta.title:catalog[sample][0]
  if(!meta.synthetic)$('#tag').textContent='CELLMAP   /   CROP '+meta.crop
  document.title=home?'NANOFORM — The architecture of a cell':$('#specimen').textContent+' · NANOFORM'
  $('#sub').textContent=shape.join(' × ')+' voxels   ·   '+spacing[0]+' nm grid'
  $('#kind').textContent=meta.synthetic?'Synthetic slice':'EM slice · '+meta.emSpacingNm+' nm native'
  $('#contour').hidden=!manifest.maskBits
  $('#z').max=shape[0]-1
  $('#z').value=sample==='cos'?184:Math.floor(shape[0]/2)
  $('#z').oninput=()=>{if(!state.cut&&!state.plane)$('#plane').click();slice()}
  const canvas=$('#slice canvas')
  canvas.width=shape[2];canvas.height=shape[1]
  new ResizeObserver(()=>{
    position()
    $('#scale').textContent='100 nm'
    $('#scale').style.width=100*Math.min(canvas.clientHeight/(shape[1]*spacing[1]),canvas.clientWidth/(shape[2]*spacing[2]))+'px'
  }).observe(canvas)
  if(!home){
    const v=['x','y','z'].map(k=>params.has(k)?Number(params.get(k)):NaN)
    if(v.every((n,i)=>Number.isInteger(n)&&n>=0&&n<shape[2-i]))probe(v)
    else slice()
    import('./orthos.js').then(m=>{
      refreshOrtho=m.installOrthos({manifest,base,colors,state,probe,chunk})||(()=>{})
      refreshOrtho()
    }).catch(()=>$('#ortho').insertAdjacentHTML('beforeend','<p>Additional planes could not load. Reload to retry.</p>'))
  }else state.z=100
  layers()
  change(mode)
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
    if(document.body.classList.contains('home')){
      document.body.classList.remove('home')
      history.replaceState(null,'','?sample=crop162')
    }
    change(b.dataset.mode)
  })
  $('#source').onclick=()=>dialog(provenance(sample,manifest)+
    '<h2>Coverage & coordinates</h2><p>'+ids.length+' included classes · '+ids.join(', ')+'. '+(demo?'Synthetic only.':kidney?'The nuclear envelope is nested within ER.':'Only the mitochondrial mask is included. No other class was measured.')+' Probe positions are crop-relative voxel centers in nm. Select an EM pixel or pick a surface in Probe mode. Mesh picks round to the nearest grid center.</p>'+
    '<p>Single crops cannot establish population differences. Compare shows one-step mask erosion and dilation. Validation covers geometry and file consistency, not annotation accuracy.</p>')
  $('#source').disabled=$('#export').disabled=false
  $('#export').onclick=()=>{
    dialog('<h2>Export measurements</h2><p>All structures, full volume. Includes the current distance threshold.</p><button class="solid" id="json">Complete JSON</button><button id="csv">Morphology CSV</button>')
    $('#json').onclick=()=>download(JSON.stringify({...manifest,view:state,mode},null,2),'application/json','json')
    $('#csv').onclick=()=>download(['sample,class,volume_nm3,capped_area_nm2,threshold_nm,attribution',...manifest.layers.map(l=>[sample,l.id,l.volume,l.area,state.threshold,JSON.stringify(meta.attribution||'Synthetic test fixture')].join(','))].join('\n'),'text/csv','csv')
  }
  const {createScene}=await import('./scene.js')
  scene=await createScene($('#stage'),manifest,base,colors,id=>{if(!document.body.classList.contains('home'))select(id)},p=>{if(!document.body.classList.contains('home'))probe(p)})
  $('#message').textContent=''
  const showLOD=()=>$('#renderer').textContent='3D  /  '+$('#stage').dataset.renderer.toUpperCase()+' · '+$('#stage').dataset.lod.toUpperCase()+(manifest.compact?' · COMPACT':'')
  showLOD()
  new MutationObserver(showLOD).observe($('#stage'),{attributes:true,attributeFilter:['data-lod']})
  update()
}
$('#source').disabled=$('#export').disabled=true
$('#compare').onclick=()=>compare(dialog,download,colors)
$('#switch').onclick=()=>{
  dialog(`<small>VOLUME LIBRARY</small><h1>Explore a crop</h1>
  ${Object.entries(catalog).map(([key,[name]])=>`<a class="sample" href="?sample=${key}"><img src="./data/${key}/mid.png" alt="">${name}<small>${key===sample?'CURRENT':'OPEN ↗'}</small></a>`).join('')}`)
}
async function start(){
  const other=['errors','study'].find(c=>document.body.classList.contains(c))
  if(!other){
    if(!home){
      $('#atlas-nav').setAttribute('aria-current','page')
      $('#atlas-nav').href=location.search
    }
    return init()
  }
  const root=other==='errors'?$('#evaluation'):$('#study')
  $('#'+(other==='errors'?'review':'study')+'-nav').setAttribute('aria-current','page')
  document.title=(other==='errors'?'Model review':'Case study')+' · NANOFORM'
  $('#source').disabled=false
  $('#source').onclick=()=>dialog(`<small>METHODS & DATA</small><h2>Frozen mitochondrial segmentation</h2><p>A 3D convolutional model trained on a Tesla T4 used two disjoint internal regions for selection. Its unit-weight checkpoint and shared threshold 0.75 were frozen before evaluation. CPU replay matched every internal mask voxel. The other kidney and COS-7 slabs had been used in earlier work. HeLa was the only independent volume.</p><p>HeLa was evaluated on its native 15 nm grid using pooled training intensity statistics. No target-dependent adjustment. No CellMap mesh covers this specimen. The atlas meshes are annotation surfaces, not predictions. This is exploratory research only.</p><p>CellMap Project Team et al., Janelia · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · cropped EM and binary masks. Kidney <a href="https://doi.org/10.25378/janelia.16913035.v2">EM</a> / <a href="https://doi.org/10.25378/janelia.24247258.v1">labels</a>. COS-7 <a href="https://doi.org/10.25378/janelia.24943716.v1">EM</a> / <a href="https://doi.org/10.25378/janelia.24256111.v1">labels</a>.</p><p>Narayan & Conrad · <a href="https://doi.org/10.6019/EMPIAR-10982">EMPIAR-10982</a> · CC0. Instance IDs merged into a binary mask.</p><a href="./frozen/report.json" download>Download frozen report ↓</a>`)
  try{
    if(other==='errors')await (await import('./evaluation.js')).evaluation(root,['kidney','cos','hela'].includes(sample)?sample:'kidney')
    else await (await import('./study.js')).study(root)
  }catch{
    root.innerHTML='<p role="alert">This view could not load. <a href="">Retry</a></p>'
  }
}
$('#slice canvas').onkeydown=e=>{
  if(!manifest||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const [x,y,z]=state.cursor||[100,100,state.z]
  const step=e.shiftKey?10:1
  probe([Math.max(0,Math.min(manifest.shape[2]-1,x+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')))),Math.max(0,Math.min(manifest.shape[1]-1,y+step*((e.key==='ArrowDown')-(e.key==='ArrowUp')))),z])
}
start().catch(()=>fail('Volume unavailable.'))
