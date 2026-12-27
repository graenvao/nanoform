import './orthos.css'

export function installOrthos({manifest,colors,state,probe,chunk}){
  const [d,h,w]=manifest.shape, [dz,dy,dx]=manifest.spacing
  const toggle=document.createElement('button')
  toggle.id='orthos-toggle'
  toggle.setAttribute('aria-expanded','false')
  toggle.setAttribute('aria-controls','orthos')
  toggle.innerHTML='Linked sections <span>XZ + YZ</span>'
  const panel=document.createElement('div')
  panel.id='orthos'
  panel.hidden=true
  panel.innerHTML='<div role="status"></div><button hidden>Retry sections</button><div class="orthos-grid"></div><p>Click to probe or use arrow keys. Shift moves 10 voxels. Z increases downward.</p>'
  document.querySelector('#ortho').append(toggle,panel)
  const status=panel.firstChild, retry=panel.querySelector('button'), grid=panel.querySelector('.orthos-grid')
  const point=()=>state.cursor?.slice()??[Math.floor(w/2),Math.floor(h/2),state.z]
  const clamp=(v,n)=>Math.min(n-1,Math.max(0,v))
  const views=['XZ','YZ'].map((axis,i)=>{
    const n=i?h:w, pitch=i?dy:dx
    const el=document.createElement('div')
    const length=[500,200,100,50,20,10,5,2,1].find(x=>x<=n*pitch*.32)??n*pitch/4
    el.innerHTML='<div class="orthos-label"><b>'+axis+'</b><span></span></div><div class="orthos-image"><canvas tabindex="0" aria-label="'+axis+' section, arrow keys to probe"></canvas><i></i></div><div class="orthos-scale"><i></i>'+length+' nm</div>'
    grid.append(el)
    const canvas=el.querySelector('canvas'), frame=el.querySelector('.orthos-image')
    canvas.width=n
    canvas.height=d
    canvas.style.aspectRatio=(n*pitch)+' / '+(d*dz)
    el.querySelector('.orthos-scale i').style.width=100*length/(n*pitch)+'%'
    canvas.onclick=e=>{
      const rect=canvas.getBoundingClientRect(), p=point()
      p[i]=clamp(Math.floor(n*(e.clientX-rect.left)/rect.width),n)
      p[2]=clamp(Math.floor(d*(e.clientY-rect.top)/rect.height),d)
      probe(p)
    }
    canvas.onkeydown=e=>{
      const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
      if(!delta)return
      e.preventDefault()
      e.stopPropagation()
      const p=point(), s=e.shiftKey?10:1
      p[i]=clamp(p[i]+delta[0]*s,n)
      p[2]=clamp(p[2]+delta[1]*s,d)
      probe(p)
    }
    const ctx=canvas.getContext('2d'), image=ctx.createImageData(n,d), mask=new Uint8Array(n*d)
    return (blocks,p,palette)=>{
      const fixed=p[1-i]
      el.querySelector('span').textContent=(i?'X ':'Y ')+fixed*(i?dx:dy)+' nm'
      frame.style.setProperty('--cx',100*(p[i]+.5)/n+'%')
      frame.style.setProperty('--cz',100*(p[2]+.5)/d+'%')
      for(let z=0;z<d;z++){
        const [a,b]=blocks[z>>4]
        for(let u=0;u<n;u++){
          const k=(z%16)*w*h+(i?u*w+fixed:fixed*w+u), j=z*n+u
          image.data[4*j]=image.data[4*j+1]=image.data[4*j+2]=a[k]
          image.data[4*j+3]=255
          if(b)mask[j]=b[k]
        }
      }
      if(palette)for(let j=0;j<mask.length;j++){
        if(!mask[j])continue
        const inside=j%n&&j%n!==n-1&&j>=n&&j<n*(d-1)
        const edge=mask[j]&~(inside?mask[j-1]&mask[j+1]&mask[j-n]&mask[j+n]:0)
        if(edge)palette.forEach((rgb,l)=>{
          if(rgb!==null&&(edge&(1<<l)))image.data.set([rgb>>16,(rgb>>8)&255,rgb&255,255],4*j)
        })
      }
      ctx.putImageData(image,0,0)
    }
  })
  let revision=0
  async function refresh(){
    const ticket=++revision
    if(panel.hidden)return
    retry.hidden=true
    const palette=state.contour&&manifest.maskBits?.map(id=>state.visible.includes(id)?parseInt(colors[id].slice(1),16):null)
    try{
      if(grid.hidden)status.textContent='Loading linked sections…'
      const blocks=await Promise.all(Array.from({length:Math.ceil(d/16)},(_,i)=>{
        const size=w*h*Math.min(16,d-i*16)
        return Promise.all([chunk('z'+i*16,size),palette?chunk('m'+i*16,size):null])
      }))
      if(ticket!==revision)return
      const p=point()
      for(const draw of views)draw(blocks,p,palette)
      grid.hidden=false
      status.textContent=state.cursor?'':'Centered on X and Y'
    }catch{
      if(ticket!==revision)return
      grid.hidden=true
      status.textContent='Section data unavailable.'
      retry.hidden=false
    }
  }
  grid.hidden=true
  retry.onclick=refresh
  toggle.onclick=()=>{
    panel.hidden=!panel.hidden
    toggle.setAttribute('aria-expanded',String(!panel.hidden))
    if(!panel.hidden&&!state.cursor)probe(point())
    refresh()
  }
  return refresh
}
