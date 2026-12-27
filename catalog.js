export const catalog={
  crop162:['Mouse kidney','24247258.v1','16913035.v2'],
  cos:['COS-7','24256111.v1','24943716.v1'],
}
export function cite(key,m){
  if(m.meta.synthetic)return 'Synthetic test fixture'
  const [,labels,em]=catalog[key]
  return 'CellMap Project Team et al., Janelia Research Campus, CC BY 4.0. doi:10.25378/janelia.'+labels+' and doi:10.25378/janelia.'+em+'. '+m.meta.collection+' crop '+m.meta.crop+'. Aligned EM, cropped masks, class meshes and derived measurements.'
}
export async function readSample(key){
  const r=await fetch('./data/'+key+'/manifest.json',{signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error('Manifest HTTP '+r.status)
  const m=await r.json()
  if(!m.layers?.length||!m.shape?.every(v=>v>0)||m.shape.length!==3||!m.spacing?.every(v=>v>0)||m.spacing.length!==3||!Array.isArray(m.pairs)||m.meta.synthetic!==(key==='demo'))throw Error('Invalid volume')
  m.meta.attribution=cite(key,m)
  return m
}
export function provenance(key,m){
  const {meta,layers,compact}=m
  const [,labels,em]=catalog[key]||[]
  const stats=[0,1].slice(0,compact?1:2).map(j=>{
    const lods=layers.map(l=>l.lods[j])
    const max=k=>Math.max(...lods.map(l=>Math.abs(l[k]))).toFixed(3)
    return `<tr><td>${j?'Fine':'Coarse'}</td><td>${lods.reduce((a,l)=>a+l.triangles,0).toLocaleString()}</td><td>${max('areaErrorPct')}%</td><td>${max('volumeErrorPct')}%</td></tr>`
  }).join('')
  return `<small>METHODS / VALIDATION</small><h2>${meta.synthetic?meta.title:meta.collection+' · crop '+meta.crop}</h2>
  <p>${meta.attribution}</p>
  ${meta.synthetic?'':`<a href="https://doi.org/10.25378/janelia.${labels}">Annotations ↗</a> · <a href="https://doi.org/10.25378/janelia.${em}">EM ↗</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0 ↗</a>
  <p>Native EM ${meta.emSpacingNm} nm · label grid ${m.spacing[0]} nm. ${meta.emResampling||''}. Aligned pixels do not add native resolution. Z is relative to the first grid center. Only selected annotations in a bounded crop are shown.</p>`}
  <p>Class volumes use voxel counts. Area uses the full marching cubes mesh with artificial caps. Minimum distances use six-neighbor boundary voxel centers. The heatmap interpolates vertex values. Visibility and cuts do not change measurements.</p>
  ${m.overlaps?.length?`<p>Shared voxels · ${m.overlaps.map(o=>o.a+' / '+o.b+' '+o.voxels.toLocaleString()).join(', ')}. Avoid adding overlapping volumes.</p>`:''}
  <h2>Mesh diagnostics</h2><table><tr><th>LOD</th><th>Triangles</th><th>Δ area</th><th>Δ volume</th></tr>${stats}</table>
  <p>Largest absolute class deviations from full mesh area and voxel volume. These measure geometric approximation only. Export JSON for checksums and per-class diagnostics.</p>
  ${compact?'':`<a href="?sample=${meta.synthetic?'crop162':'demo'}">Load ${meta.synthetic?'kidney crop 162':'synthetic test fixture'} →</a>`}`
}
