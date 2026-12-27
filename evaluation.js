import './evaluation.css'

const samples={hela:'HeLa',kidney:'Mouse kidney',cos:'COS-7'}
const orders=['xy','xz','yz']
const labels=['True negative','False positive','False negative','True positive']
const palette=['#9da9b4','#ff865d','#b193ff','#54eacf']
const colors=palette.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)))
const modes={em:'EM',gt:'Ground truth',pred:'Prediction',errors:'Errors'}
const codes=['tn','fp','fn','tp']
const axes=['x','y','z']
const pct=n=>(100*n).toFixed(2)+'%'
const fmt=n=>Number.isFinite(n)?n.toFixed(5):'—'
const number=n=>n.toLocaleString('en-US')
async function read(path){
  const response=await fetch('./frozen/'+path,{signal:AbortSignal.timeout(45000)})
  if(!response.ok)throw Error('Unable to load '+path+' · HTTP '+response.status)
  return path.endsWith('.json')?response.json():response.arrayBuffer()
}
async function verify(manifest,report,s,key,buffer){
  const result=report.results[key]
  const valid=s?.file===key+'.bin' && manifest.axes==='ZYX' &&
    s.shape.length===3 && s.shape.every(n=>Number.isSafeInteger(n)&&n>0) &&
    s.spacing.length===3 && s.spacing.every(n=>n===s.spacing[0]&&n>0) &&
    s.origin.length===3 && s.origin.every(Number.isFinite) &&
    manifest.threshold===report.threshold && manifest.checkpoint===report.checkpoint
  if(!valid)throw Error('Inconsistent experiment metadata.')
  const length=s.shape.reduce((a,b)=>a*b)
  if(length!==result.total||buffer.byteLength!==2*length)throw Error('Volume size mismatch.')
  if(globalThis.crypto?.subtle){
    const digest=await crypto.subtle.digest('SHA-256',buffer)
    const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
    if(hex!==s.sha256)throw Error('Volume checksum mismatch.')
  }
  const codesView=new Uint8Array(buffer,length),counts=new Uint32Array(4)
  for(let i=0;i<length;i++)counts[codesView[i]]++
  if(counts.reduce((a,b)=>a+b)!==length ||
    codes.some((k,i)=>counts[i]!==s.metrics[k]||counts[i]!==result.model[k]))
    throw Error('Volume and evaluation counts disagree.')
  return [new Uint8Array(buffer,0,length),codesView]
}

export async function evaluation(root,key){
  root.innerHTML='<div class="ev-notice" role="status">Loading frozen evaluation…</div>'
  try{
    if(!Object.hasOwn(samples,key))throw Error('Unrecognized sample.')
    const [manifest,report,buffer]=await Promise.all([read('manifest.json'),read('report.json'),read(key+'.bin')])
    const s=manifest.samples.find(s=>s.id===key)
    const [em,errors]=await verify(manifest,report,s,key,buffer)
    show(root,key,s,report,manifest,em,errors)
  }catch(e){
    root.innerHTML='<div class="ev-notice" role="alert"><h2>Evaluation unavailable</h2><p></p><button id="ev-retry">Retry</button><a href="?sample=crop162">Open atlas ↗</a></div>'
    root.querySelector('p').textContent=e.message
    root.querySelector('#ev-retry').onclick=()=>evaluation(root,key)
  }
}

function show(root,key,s,report,manifest,em,errors){
  const $=selector=>root.querySelector(selector)
  const result=report.results[key],m=result.model
  const dims=Object.fromEntries(axes.map((a,i)=>[a,s.shape[2-i]]))
  const params=new URLSearchParams(location.search)
  const clamp=(a,n)=>Math.max(0,Math.min(dims[a]-1,n))
  const initial=Object.fromEntries(axes.map(a=>{
    const q=params.get(a)
    return [a,clamp(a,/^-?\d+$/.test(q)?Number(q):a==='z'?s.slice:Math.floor(dims[a]/2))]
  }))
  const pos={...initial}
  const stride={x:1,y:dims.x,z:dims.x*dims.y}
  const index=()=>pos.x+pos.y*stride.y+pos.z*stride.z
  const absolute=()=>axes.map((a,i)=>s.origin[2-i]+pos[a]*s.spacing[2-i])
  const dot=i=>'<i style="--tone:'+palette[i]+'"></i>'
  const compare=result.dice_delta>=0?'above':'below'
  const main=key==='cos'?'xz':'xy'
  let mode='errors'
  root.innerHTML=`
    <div class="ev-lab">
      <div class="ev-top">
        <div><small>MITOBENCH &nbsp; / &nbsp; FROZEN 03</small><h1>Segmentation errors</h1></div>
        <div class="ev-modes" role="group" aria-label="Overlay">${Object.entries(modes).map(([id,text])=>`<button data-overlay="${id}">${text}</button>`).join('')}</div>
      </div>
      <div class="ev-grid">
        ${orders.map(pair=>{
          const axis=axes.find(a=>!pair.includes(a))
          return `<div class="ev-plane ${pair===main?'ev-major':''}" data-pair="${pair}">
            <div class="ev-plane-head"><button title="Make ${pair.toUpperCase()} the large view" data-enlarge="${pair}">${pair.toUpperCase()} <span>⤢</span></button><output for="ev-${axis}"></output></div>
            <div class="ev-window"><div class="ev-frame">
              <canvas data-plane="${pair}" tabindex="0" aria-label="${pair.toUpperCase()} slice. Arrow keys move crosshair. Page Up and Page Down change section."></canvas>
              <div class="ev-hair"></div><div class="ev-ruler"></div>
            </div></div>
            <input id="ev-${axis}" type="range" min="0" max="${dims[axis]-1}" step="1" aria-label="${axis.toUpperCase()} slice">
          </div>`
        }).join('')}
      </div>
      <div class="ev-bottom"><div id="ev-legend"></div><span>Drag to probe · Arrow keys move · PgUp / PgDn slice</span></div>
    </div>
    <div class="ev-panel">
      <div class="ev-block">
        <div class="ev-row"><small>SPECIMEN</small><select id="ev-sample" aria-label="Evaluation specimen">${Object.entries(samples).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></div>
        <p id="ev-split"></p>
        <div class="ev-row"><h2>Linked probe</h2><button id="ev-center">Reset</button></div>
        <div id="ev-voxel" aria-live="polite"></div>
        ${key==='hela'?'<p>HeLa coordinates use a local origin. No 3D mesh is available.</p>':'<a id="ev-atlas">Locate in 3D atlas ↗</a>'}
      </div>
      <div class="ev-block">
        <div class="ev-row"><h2>Volume scores</h2><button id="ev-export">Export JSON ↓</button></div>
        <div class="ev-score"><span id="ev-dice">${fmt(m.dice)}</span> Dice</div>
        <div class="ev-track"><i style="width:${100*m.dice}%"></i><b style="left:${100*result.foreground.dice}%"></b></div>
        <p>${fmt(Math.abs(result.dice_delta))} ${compare} the all-positive baseline of ${fmt(result.foreground.dice)}.</p>
        <div class="ev-metrics">${[['IoU',fmt(m.iou)],['Precision',pct(m.precision)],['Recall',pct(m.recall)]].map(([name,v])=>`<div>${name}<output>${v}</output></div>`).join('')}</div>
        <p>At threshold ${manifest.threshold}, the model missed ${pct(1-m.recall)} of annotated mitochondrial voxels.</p>
      </div>
      <div class="ev-block">
        <h2>Voxel counts</h2><p>Select a row to find the next matching voxel in scan order.</p>
        ${[1,2,3,0].map(i=>`<button class="ev-count" data-find="${i}" ${!m[codes[i]]?'disabled':''}>${dot(i)}${labels[i]}<output>${number(m[codes[i]])}</output><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M3 13L13 3M4 3H13V12"/></svg></button>`).join('')}
        <p>${number(result.total)} voxels · Scores cover the entire evaluation region. Overlay and probe changes leave them fixed.</p>
        <p id="ev-credit"></p><div id="ev-dois"></div>
      </div>
    </div>`
  $('#ev-credit').textContent=s.credit
  for(const doi of s.dois){
    const a=document.createElement('a')
    a.href='https://doi.org/'+doi
    a.textContent=doi
    $('#ev-dois').append(a)
  }
  $('#ev-split').textContent=s.split+' · '+s.spacing[0]+' nm grid · '+s.shape.join(' × ')+' ZYX'
  $('#ev-sample').value=key
  $('#ev-sample').onchange=e=>{location.search='?sample='+e.target.value+'&view=errors'}
  $('#ev-export').onclick=()=>{
    const payload={sample:s,run:manifest.run,threshold:report.threshold,arm:manifest.arm,checkpoint:report.checkpoint,protocol:report.protocol,
      results:result,probe:{indicesXYZ:[pos.x,pos.y,pos.z],locationNmXYZ:absolute(),em:em[index()],code:codes[errors[index()]]},overlay:mode}
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}))
    a.download='MitoBench-03-'+key+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  const drawViews=orders.map(pair=>{
    const [u,v]=pair,axis=axes.find(a=>!pair.includes(a))
    const box=$('[data-pair='+pair+']'),frame=box.querySelector('.ev-frame'),ruler=box.querySelector('.ev-ruler')
    const canvas=box.querySelector('canvas'),ctx=canvas.getContext('2d')
    const w=canvas.width=dims[u],h=canvas.height=dims[v],image=ctx.createImageData(w,h)
    const slider=box.querySelector('input')
    const nm=s.spacing[0]===15?500:w>=160?100:80
    ruler.textContent=nm+' nm'
    ruler.style.width=100*nm/(s.spacing[0]*w)+'%'
    frame.style.aspectRatio=w+'/'+h
    frame.style.width='min(100%, '+100*w/h+'cqh)'
    box.querySelector('button').onclick=()=>{
      $('.ev-major').classList.remove('ev-major')
      box.classList.add('ev-major')
    }
    slider.oninput=()=>{pos[axis]=Number(slider.value);update()}
    function move(e){
      const rect=canvas.getBoundingClientRect()
      pos[u]=clamp(u,Math.floor((e.clientX-rect.left)*w/rect.width))
      pos[v]=clamp(v,Math.floor((e.clientY-rect.top)*h/rect.height))
      update()
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0)return
      canvas.focus({preventScroll:true})
      canvas.setPointerCapture(e.pointerId)
      move(e)
    }
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e)}
    canvas.onkeydown=e=>{
      const action={ArrowLeft:[u,-1],ArrowRight:[u,1],ArrowUp:[v,-1],ArrowDown:[v,1],PageUp:[axis,1],PageDown:[axis,-1]}[e.key]
      if(!action)return
      e.preventDefault()
      const [a,d]=action
      pos[a]=clamp(a,pos[a]+d*(e.shiftKey?10:1))
      update()
    }
    let last=''
    return ()=>{
      frame.style.setProperty('--u',100*(pos[u]+.5)/w+'%')
      frame.style.setProperty('--v',100*(pos[v]+.5)/h+'%')
      const next=mode+pos[axis]
      if(next===last)return
      last=next
      slider.value=pos[axis]
      slider.style.setProperty('--pct',100*pos[axis]/(dims[axis]-1)+'%')
      box.querySelector('output').textContent=axis.toUpperCase()+'  '+pos[axis]+' / '+(dims[axis]-1)
      let pixel=0
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const at=pos[axis]*stride[axis]+j*stride[v]+i*stride[u],g=em[at],e=errors[at]
        const c=mode==='errors'?e:mode==='gt'&&(e&2)?2:mode==='pred'&&(e&1)?3:0
        for(let k=0;k<3;k++)image.data[pixel++]=c ? .35*g+.65*colors[c][k] : g
        image.data[pixel++]=255
      }
      ctx.putImageData(image,0,0)
    }
  })
  function update(){
    drawViews.forEach(fn=>fn())
    const at=index(),e=errors[at]
    $('#ev-voxel').innerHTML=`<div>${dot(e)}${labels[e]} · EM ${em[at]}</div><div>X ${pos.x} &nbsp; Y ${pos.y} &nbsp; Z ${pos.z}</div><div>${key==='hela'?'Local':'Source'} · ${absolute().join(' · ')} nm</div>`
    if(key!=='hela')$('#ev-atlas').href='?sample='+(key==='cos'?'cos':'crop162')+'&x='+pos.x+'&y='+(pos.y+(key==='cos'?160:0))+'&z='+(pos.z+(key==='kidney'?160:0))
  }
  function overlay(id){
    mode=id
    root.querySelectorAll('[data-overlay]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.overlay===id)))
    $('#ev-legend').innerHTML=mode==='errors'?[1,2,3,0].map(i=>'<span>'+dot(i)+labels[i]+'</span>').join(''):
      mode==='em'?'EM intensity':dot(mode==='gt'?2:3)+modes[mode]+' · mitochondria'
    update()
  }
  root.querySelectorAll('[data-overlay]').forEach(b=>b.onclick=()=>overlay(b.dataset.overlay))
  $('#ev-center').onclick=()=>{Object.assign(pos,initial);update()}
  root.querySelectorAll('[data-find]').forEach(b=>b.onclick=()=>{
    const code=Number(b.dataset.find)
    let i=errors.indexOf(code,index()+1)
    if(i<0)i=errors.indexOf(code)
    pos.x=i%dims.x
    pos.y=Math.floor(i/stride.y)%dims.y
    pos.z=Math.floor(i/stride.z)
    overlay('errors')
  })
  overlay('errors')
}
