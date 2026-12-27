import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const V = T.Vector3
const ramp = (v) => ({ value: v })
const vertexShader = `
  attribute float proximity;
  varying float dist, depthZ;
  varying vec3 n;
  void main(){
    dist = proximity;
    depthZ = position.z;
    n = normalMatrix * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`
const fragmentShader = `
  varying float dist, depthZ;
  varying vec3 n;
  uniform float limitZ, threshold, intensity, band;
  uniform vec3 tint;
  void main(){
    if(depthZ>limitZ) discard;
    vec3 N = normalize(n);
    if(N.z<0.) N=-N;
    float key = max(dot(N,normalize(vec3(-.6,.82,.5))),0.);
    float back = max(dot(N,normalize(vec3(.86,.25,-.24))),0.);
    float rim = pow(1.-N.z,2.5);
    float highlight = pow(max(dot(N,normalize(vec3(-.32,.52,1.))),0.),18.);
    vec3 pigment = tint;
    if(threshold>=0.){
      pigment = dist<=threshold ?
         mix(vec3(1.,.97,.35),vec3(1.,.34,.06),dist/max(threshold,.001)) :
         mix(vec3(.31,.39,.45),tint,.22);
    }
    vec3 c = pigment*(.27+.77*key+.18*back)
      + vec3(.28,.45,.58)*back*back
      + mix(pigment,vec3(1.),.45)*(.34*rim+.26*highlight);
    if(limitZ-depthZ<band) c=mix(c,vec3(.88,1.,.98),.65);
    gl_FragColor=vec4(c*intensity,1.);
  }`

// Orthographic depth differences are linear, so the occlusion radius is
// expressed in specimen coordinates independent of the zoom level.
function createGPU(canvas, context){
  const renderer = new T.WebGLRenderer({canvas,context,alpha:true,premultipliedAlpha:false})
  const depth = new T.DepthTexture(1,1)
  const target = new T.WebGLRenderTarget(1,1,{depthTexture:depth})
  const uniforms = {rgb:ramp(target.texture), zMap:ramp(depth), radius:ramp(new T.Vector2())}
  const quad = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec2 st;
      void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D rgb, zMap;
      uniform vec2 radius;
      void main(){
        vec4 c=texture2D(rgb,st);
        if(c.a>0.99){
          float z = texture2D(zMap,st).r;
          float seed=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
          vec2 d=vec2(cos(seed*6.28),sin(seed*6.28));
          float occlusion=0.;
          for(int i=0;i<16;i++){
            d=mat2(-.737,.676,-.676,-.737)*d;
            float t=(float(i)+.6)/16.;
            float dz=(z-texture2D(zMap,st+d*t*t*radius).r)*10.;
            occlusion+=smoothstep(.001,.002+t*t*.048,dz)*(1.-smoothstep(.05,.16,dz));
          }
          c.rgb*=max(.36,1.-occlusion*.064)+(seed-.5)*.044;
        }
        if(c.a>.001) c.rgb/=c.a;
        gl_FragColor=c;
      }`
  }))
  quad.frustumCulled=false
  const screen = new T.Camera()
  return {
    draw(scene,camera,w,h){
      if(canvas.width!==w || canvas.height!==h){
        renderer.setSize(w,h,false)
        target.setSize(w,h)
      }
      uniforms.radius.value.set(.075*camera.zoom/(camera.right-camera.left),.075*camera.zoom/(camera.top-camera.bottom))
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(quad,screen)
    },
    dispose(){
      target.dispose()
      quad.geometry.dispose()
      quad.material.dispose()
      renderer.dispose()
    }
  }
}

// Timeout covers both the HTTP response and its body. A failed coarse
// layer cancels the batch. Fine meshes are optional and swapped atomically.
async function loadGeometry(url, parent, triangles, maxDistance){
  const signal=AbortSignal.any([parent,AbortSignal.timeout(20000)])
  const result=await fetch(url,{signal})
  if(!result.ok) throw Error('Mesh unavailable ('+result.status+') '+url)
  const data=await result.arrayBuffer()
  signal.throwIfAborted()
  const invalid=()=>{ throw Error('Invalid mesh '+url) }
  if(data.byteLength<8) invalid()
  const [nv,ni]=new Uint32Array(data,0,2)
  if(nv<3 || ni<3 || ni%3 || data.byteLength!==8+nv*16+ni*4) invalid()
  if(triangles!==undefined && ni/3!==triangles) invalid()
  const points=new Float32Array(data,8,3*nv)
  const distances=new Float32Array(data,8+12*nv,nv)
  const indices=new Uint32Array(data,8+16*nv,ni)
  // Bound positions generously to permit decimation beyond padded borders.
  for(let i=0;i<points.length;i++) if(!(Math.abs(points[i])<=2*maxDistance)) invalid()
  for(let i=0;i<nv;i++) if(!(distances[i]>=0 && distances[i]<=maxDistance)) invalid()
  for(let i=0;i<ni;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(a>=nv||b>=nv||c>=nv||a===b||b===c||a===c) invalid()
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(points,3))
  geometry.setAttribute('proximity',new T.BufferAttribute(distances,1))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

// Fit arbitrary samples to the occupied region at the initial view angle.
// Use raw vertex extrema instead of the crop corners so sparse masks retain detail.
function framing(meshes, direction){
  const right=new V().crossVectors(new V(0,1,0),direction).normalize()
  const up=new V().crossVectors(direction,right).normalize()
  const axis=direction.clone().normalize()
  const p=new V(), projected=new V(), bounds=new T.Box3()
  for(const m of meshes){
    const points=m.geometry.attributes.position
    for(let j=0;j<points.count;j++){
      p.fromBufferAttribute(points,j).applyMatrix4(m.matrixWorld)
      bounds.expandByPoint(projected.set(right.dot(p),up.dot(p),axis.dot(p)))
    }
  }
  const mid=bounds.getCenter(new V()), size=bounds.getSize(new V())
  const center=new V().addScaledVector(right,mid.x).addScaledVector(up,mid.y+.022*size.y)
    .addScaledVector(axis,mid.z)
  return {center,size}
}

function frame(half){
  const points=[]
  for(let i=0;i<8;i++){
    const v=half.clone().multiply(new V(i&1?1:-1,i&2?1:-1,i&4?1:-1))
    for(const a of ['x','y','z']){
      const p=v.clone()
      p[a]*=.86
      points.push(v,p)
    }
  }
  return new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({color:0xb6dfeb,transparent:true,opacity:.36}))
}

export async function createScene(container,manifest,base,colors,onPick,onProbe){
  const {layers,spacing,shape}=manifest
  const extent = new V(...shape.map((n,i)=>n*spacing[i]).reverse())
  const maxDistance=extent.length()
  const scale=1/Math.max(...extent.toArray())
  const half=extent.multiplyScalar(.5*scale)
  const abort=new AbortController()
  const geometries=[]
  const load=async ({id,lods},lod)=>{
    const g=await loadGeometry(base+id+'-'+lod+'.bin',abort.signal,lods?.[lod]?.triangles,maxDistance)
    geometries.push(g)
    return g
  }
  const coarse=await Promise.all(layers.map(l=>load(l,0))).catch(e=>{
    abort.abort()
    geometries.forEach(g=>g.dispose())
    throw e
  })
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,10.01)
  const canvas=document.createElement('canvas')
  canvas.style.cssText='width:100%;height:100%;display:block;cursor:grab;touch-action:none'
  canvas.setAttribute('aria-label','3D specimen. Drag or arrows to orbit, scroll or plus/minus to zoom, select a surface to inspect.')
  canvas.tabIndex=0
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return
    e.preventDefault()
    flight=null;axis=null
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')controls.rotateLeft(e.key==='ArrowLeft'?.12:-.12)
    else if(e.key.startsWith('Arrow'))controls.rotateUp(e.key==='ArrowUp'?.12:-.12)
    else camera.zoom=Math.min(24,Math.max(.28,camera.zoom*(e.key==='-'?1/1.15:1.15)))
    camera.updateProjectionMatrix()
    controls.update();invalidate()
  })
  canvas.addEventListener('webglcontextlost',()=>{
    const note=document.querySelector('#renderer')
    note.innerHTML='<a href="">3D context lost · Reload</a>'
    note.setAttribute('role','alert')
  })
  const context=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false})
  const backend=context?createGPU(canvas,context):createSoftware(canvas)
  container.dataset.renderer=context?'webgl':'software'
  container.append(canvas)
  const ruler=document.createElement('div')
  ruler.className='scene-scale'
  ruler.style.cssText='position:absolute;left:4%;bottom:13%;pointer-events:none;white-space:nowrap;text-align:center;color:#def7f6;font:11px var(--mono,monospace);text-shadow:0 1px 4px #000;padding-bottom:6px;border-bottom:2px solid currentColor;filter:drop-shadow(0 1px 2px #020b11)'
  const marker=document.createElement('div')
  marker.className='scene-crosshair'
  marker.style.cssText='position:absolute;pointer-events:none;transform:translate(-50%,-50%);width:28px;height:28px;filter:drop-shadow(0 1px 2px #02131d) drop-shadow(0 0 1px black)'
  marker.innerHTML='<svg aria-hidden="true" viewBox="0 0 28 28" style="width:100%;height:100%;fill:none;stroke:#ffea9c;stroke-width:1.5"><circle cx="14" cy="14" r="6"/><path d="M14 0v10m0 8v10M0 14h10m8 0h10"/></svg>'
  marker.hidden=true
  container.append(ruler,marker)
  let controls,probing=false,cursor=null,axis=null
  function cursorStyle(){canvas.style.cursor=moving?'grabbing':probing?'crosshair':'grab'}
  // OrbitControls captures the up axis at construction. Reconnect it when
  // changing coordinate frames rather than rotating the specimen itself.
  function connect(target){
    controls?.dispose()
    controls=new OrbitControls(camera,canvas)
    controls.minZoom=.28
    controls.maxZoom=24
    controls.rotateSpeed=.65
    controls.target.copy(target)
    controls.update()
    controls.addEventListener('change',invalidate)
    controls.addEventListener('start',()=>{flight=null;axis=null;moving=true;cursorStyle();invalidate()})
    controls.addEventListener('end',()=>{moving=false;cursorStyle();invalidate()})
  }
  const shared={limitZ:ramp(1e12), threshold:ramp(-1), band:ramp(.46*spacing[0])}
  const meshes=layers.map(({id},i)=>{
    const material=new T.ShaderMaterial({
      uniforms:{...shared,tint:ramp(new T.Color(colors[id]).convertLinearToSRGB()),intensity:ramp(1)},
      side:T.DoubleSide,vertexShader,fragmentShader
    })
    const m=new T.Mesh(coarse[i],material)
    m.name=id
    m.scale.set(scale,-scale,scale)
    m.position.copy(half).addScaledVector(new V(...[...spacing].reverse()),-.5*scale).multiply(new V(-1,1,-1))
    m.updateMatrixWorld()
    scene.add(m)
    return m
  })
  const corners=frame(half)
  const x=half.x,y=half.y
  const plane=new T.LineLoop(new T.BufferGeometry().setFromPoints([
    new V(-x,-y,0),new V(x,-y,0),new V(x,y,0),new V(-x,y,0)
  ]),new T.LineBasicMaterial({color:0x9cffe9,opacity:.72,transparent:true}))
  plane.visible=false
  scene.add(corners,plane)
  const fine=[]
  let w=1,h=1,raf=0,moving=false,flight=null,homeZoom=1
  const kidney=manifest.meta?.collection==='jrc_mus-kidney' && manifest.meta?.crop===162
  const cos=manifest.meta?.collection==='jrc_cos7-1a' && manifest.meta?.crop===234
  // Crop 234 intersects three volume edges. Show the rounded surface
  // and two artificial caps together, instead of an end-on view of a cap.
  const view=kidney?[.55,1,.4]:cos?[-.45,-.52,-1]:[.55,.36,1]
  const direction=new V(...view).normalize().multiplyScalar(3)
  const {center,size}=framing(meshes,direction)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  function overlay(){
    // Orthographic magnification in CSS pixels, independent of buffer DPR.
    const pxPerNm=w*camera.zoom*scale/(camera.right-camera.left)
    const ideal=Math.min(w*.22,110)/pxPerNm
    const unit=10**Math.floor(Math.log10(ideal))
    const nm=Number(([1,2,5,10].reduce((a,b)=>Math.abs(a*unit-ideal)<Math.abs(b*unit-ideal)?a:b)*unit).toPrecision(6))
    const label=nm+' nm'
    if(ruler.textContent!==label)ruler.textContent=label
    ruler.style.width=nm*pxPerNm+'px'
    ruler.style.transform=w<700?'translateY(-24px)':''
    marker.hidden=!cursor
    if(cursor){
      const point=meshes[0].localToWorld(cursor.clone()).project(camera)
      marker.hidden=Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>1
      marker.style.left=(1+point.x)*w*.5+'px'
      marker.style.top=(1-point.y)*h*.5+'px'
    }
  }
  function render(now){
    raf=0
    if(abort.signal.aborted)return
    if(flight){
      const t=reduced?1:Math.min(1,Math.max(0,(now-flight.start)/flight.duration))
      const p=t*t*(3-2*t)
      controls.target.lerpVectors(flight.from,flight.to,p)
      const delta=flight.offset.clone().lerp(flight.endOffset,p)
      if(delta.length()<.01)delta.copy(direction)
      camera.position.copy(controls.target).add(delta.setLength(3))
      camera.zoom=T.MathUtils.lerp(flight.oldZoom,flight.zoom,p)
      camera.updateProjectionMatrix()
      controls.update()
      if(t===1)flight=null
      else invalidate()
    }
    const quick=moving||!!flight
    meshes.forEach((m,i)=>{m.geometry=(!quick&&fine[i])||coarse[i]})
    const ratio=quick ? .84 : context ? Math.min(2,Math.max(1.35,devicePixelRatio)):1
    const actual=Math.min(ratio,Math.sqrt((context?2900000:900000)/(w*h)))
    backend.draw(scene,camera,Math.max(1,Math.round(w*actual)),Math.max(1,Math.round(h*actual)),quick)
    overlay()
  }
  function invalidate(){ if(!raf)raf=requestAnimationFrame(render) }
  function travel(to,zoom,endOffset,duration=700){
    flight={from:controls.target.clone(),to,oldZoom:camera.zoom,zoom,
      offset:camera.position.clone().sub(controls.target),endOffset,start:performance.now(),duration}
    invalidate()
  }
  function reset(){
    axis=null
    if(camera.up.z!==0){
      camera.up.set(0,1,0)
      connect(controls.target.clone())
    }
    travel(center,homeZoom,direction)
  }
  function axisZoom(){
    const width=2*(axis==='yz'?half.y:half.x)
    const height=2*(axis==='xy'?half.y:half.z)
    const available=Math.max(h*.46,h-(w<700?232:270))
    return Math.min(.88*w/width,available/height)/Math.min(w,h)
  }
  function preset(name){
    if(!['xy','xz','yz'].includes(name))throw RangeError('Unknown camera preset')
    flight=null
    axis=name
    moving=false
    camera.position.set(name==='yz'?3:0,name==='xz'?3:0,name==='xy'?3:0)
    camera.up.set(0,name==='xy'?1:0,name==='xy'?0:-1)
    camera.zoom=axisZoom()
    camera.updateProjectionMatrix()
    connect(new V())
    cursorStyle()
    invalidate()
  }
  function focus(id){
    const m=meshes.find(m=>m.name===id)
    if(!m)return
    axis=null
    const box=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)
    const radius=box.getBoundingSphere(new T.Sphere()).radius
    travel(box.getCenter(new V()),Math.min(12,Math.max(homeZoom,.49/radius)),
      camera.position.clone().sub(controls.target))
  }
  function resize(){
    w=Math.max(1,container.clientWidth)
    h=Math.max(1,container.clientHeight)
    const oldZoom=homeZoom
    const viewportMin=Math.min(w,h)
    const availableHeight=Math.max(h*.46,h-(w<700?232:270))
    homeZoom=Math.min(1.25,.88*w/(size.x*viewportMin),availableHeight/(size.y*viewportMin))
    if(axis)camera.zoom=axisZoom()
    else if(flight?.to===center)flight.zoom=homeZoom
    else if(!flight && Math.abs(camera.zoom-oldZoom)<.0001)camera.zoom=homeZoom
    camera.right=w/Math.min(w,h)*.5
    camera.left=-camera.right
    camera.top=h/Math.min(w,h)*.5
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    invalidate()
  }
  resize()
  const observer=new ResizeObserver(resize)
  observer.observe(container)
  camera.position.copy(direction).applyAxisAngle(new V(0,1,0),reduced?0:-.30).add(center)
  camera.zoom=homeZoom*(reduced?1:.90)
  connect(center)
  travel(center,homeZoom,direction,1100)
  const ray=new T.Raycaster()
  let down=null
  canvas.addEventListener('pointerdown',e=>{down=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null})
  canvas.addEventListener('pointerup',e=>{
    if(!down||Math.hypot(down[0]-e.clientX,down[1]-e.clientY)>5)return
    const rect=canvas.getBoundingClientRect()
    ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
    const hit=ray.intersectObjects(meshes.filter(m=>m.visible),false)
      .find(hit=>hit.point.z<=hit.object.position.z+shared.limitZ.value*scale)
    if(!hit)return
    if((probing||e.shiftKey)&&onProbe){
      const xyz=hit.object.worldToLocal(hit.point.clone()).toArray()
      const indices=xyz.map((v,i)=>T.MathUtils.clamp(Math.round(v/spacing[2-i]),0,shape[2-i]-1))
      onProbe(indices)
    }else onPick(hit.object.name)
  })
  container.dataset.lod='coarse'
  if(context && !manifest.compact){
    Promise.all(layers.map(layer=>load(layer,1)))
      .then(loaded=>{
        if(abort.signal.aborted)return
        fine.push(...loaded)
        container.dataset.lod='fine'
        invalidate()
      })
      .catch(e=>{if(!abort.signal.aborted)console.warn('Using coarse fallback',e)})
  }
  return {
    reset,focus,preset,
    update({visible,heat,threshold,cut,z,plane:show,selected,probing:probe=false,cursor:voxel=null}){
      probing=probe
      cursorStyle()
      cursor=voxel?new V(voxel[0]*spacing[2],voxel[1]*spacing[1],voxel[2]*spacing[0]):null
      meshes.forEach(m=>{
        m.visible=visible.includes(m.name)
        m.material.uniforms.intensity.value=selected&&selected!==m.name&&!heat ? .66 : 1
      })
      shared.limitZ.value=cut?z*spacing[0]:1e12
      shared.threshold.value=heat&&layers.length>1?threshold:-1
      plane.visible=show||cut
      plane.position.z=meshes[0].position.z+z*spacing[0]*scale
      invalidate()
    },
    dispose(){
      abort.abort()
      cancelAnimationFrame(raf)
      observer.disconnect()
      controls.dispose()
      geometries.forEach(g=>g.dispose())
      meshes.forEach(m=>m.material.dispose())
      for(const obj of [corners,plane]){obj.geometry.dispose();obj.material.dispose()}
      backend.dispose()
      canvas.remove()
      ruler.remove()
      marker.remove()
    }
  }
}

// A small orthographic z-buffer for browsers without WebGL2. Rasterize
// the actual coarse mesh with per-pixel plane and distance tests.
function createSoftware(canvas){
  const ctx=canvas.getContext('2d')
  const position=new V(),normal=new V()
  function draw(scene,camera,w,h,quick){
    canvas.width=w
    canvas.height=h
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    const frame=ctx.createImageData(w,h)
    const depth=new Float32Array(w*h).fill(Infinity)
    const pix=frame.data
    const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    for(const mesh of scene.children){
      if(!mesh.visible||!mesh.isMesh)continue
      const p=mesh.geometry.attributes.position
      const n=mesh.geometry.attributes.normal
      const dist=mesh.geometry.attributes.proximity.array
      const idx=mesh.geometry.index.array
      const {limitZ,tint,intensity,threshold,band}=mesh.material.uniforms
      const mvp=projection.clone().multiply(mesh.matrixWorld)
      const nm=new T.Matrix3().getNormalMatrix(camera.matrixWorldInverse.clone().multiply(mesh.matrixWorld))
      const X=new Float32Array(p.count),Y=new Float32Array(p.count),Z=new Float32Array(p.count)
      const L=new Float32Array(p.count)
      for(let i=0;i<p.count;i++){
        position.fromBufferAttribute(p,i).applyMatrix4(mvp)
        X[i]=(1+position.x)*.5*w
        Y[i]=(1-position.y)*.5*h
        Z[i]=position.z
        normal.fromBufferAttribute(n,i).applyNormalMatrix(nm)
        if(normal.z<0)normal.negate()
        L[i]=255*intensity.value*(.28+Math.max(0,-.44*normal.x+.60*normal.y+.4*normal.z)+.33*(1-normal.z)**3)
      }
      for(let i=0;i<idx.length;i+=3){
        const a=idx[i],b=idx[i+1],c=idx[i+2]
        const ax=X[a],ay=Y[a],bx=X[b],by=Y[b],cx=X[c],cy=Y[c]
        const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if(Math.abs(det)<1e-7)continue
        const minX=Math.max(0,Math.ceil(Math.min(ax,bx,cx)))
        const maxX=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)))
        const minY=Math.max(0,Math.ceil(Math.min(ay,by,cy)))
        const maxY=Math.min(h-1,Math.floor(Math.max(ay,by,cy)))
        for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
          const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det
          const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det
          const f=1-u-v
          if(u<0||v<0||f<0)continue
          const j=y*w+x
          const z=u*Z[a]+v*Z[b]+f*Z[c]
          if(z>=depth[j])continue
          const d=limitZ.value-(u*p.getZ(a)+v*p.getZ(b)+f*p.getZ(c))
          if(d<0)continue
          depth[j]=z
          const l=u*L[a]+v*L[b]+f*L[c]
          let {r,g,b:blue}=tint.value
          if(threshold.value>=0){
            const t=u*dist[a]+v*dist[b]+f*dist[c]
            if(t<=threshold.value){r=1;g=.97-.63*t/Math.max(.001,threshold.value);blue=.12}
            else{r=.31;g=.39;blue=.45}
          }
          const edge=d<=band.value?125:0
          pix[4*j]=l*r+edge
          pix[4*j+1]=l*g+edge
          pix[4*j+2]=l*blue+edge
          pix[4*j+3]=255
        }
      }
    }
    // A short depth-only ambient shading pass at rest. Depth here is in
    // normalized device coordinates, with two units spanning the frustum.
    if(!quick){
      const radius=Math.min(.06*camera.zoom*Math.min(w,h),Math.min(w,h)/5)
      const offsets=Array.from({length:16},(_,i)=>{
        const r=radius*((i+.5)/16)**2
        const dx=Math.round(Math.cos(i*2.4)*r)
        return {dx,offset:dx+w*Math.round(Math.sin(i*2.4)*r)}
      })
      for(let j=0;j<depth.length;j++){
        if(!Number.isFinite(depth[j]))continue
        const x=j%w
        let occlusion=0
        for(let k=0;k<offsets.length;k++){
          const {dx,offset}=offsets[k]
          if(x+dx<0||x+dx>=w)continue
          const delta=5*(depth[j]-depth[j+offset])
          if(delta>.001 && delta<.16){
            occlusion+=Math.min(1,(delta-.001)/(.002+.00016*k*k),(.16-delta)/.1)
          }
        }
        const factor=Math.max(.48,1-occlusion*.05)
        pix[4*j]*=factor
        pix[4*j+1]*=factor
        pix[4*j+2]*=factor
      }
    }
    ctx.putImageData(frame,0,0)
    for(const line of scene.children){
      if(!line.visible||!line.isLine)continue
      const p=line.geometry.attributes.position
      const mvp=projection.clone().multiply(line.matrixWorld)
      ctx.strokeStyle=line.isLineLoop?'#a3ffefad':'#bdd7e336'
      ctx.beginPath()
      for(let i=0;i<p.count;i++){
        position.fromBufferAttribute(p,i).applyMatrix4(mvp)
        const x=(1+position.x)*.5*w,y=(1-position.y)*.5*h
        if(i===0||line.isLineSegments&&i%2===0)ctx.moveTo(x,y)
        else ctx.lineTo(x,y)
      }
      if(line.isLineLoop)ctx.closePath()
      ctx.stroke()
    }
  }
  return {draw,dispose(){}}
}
