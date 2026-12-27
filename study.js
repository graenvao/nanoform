import './study.css'

const cohorts = [
  ['kidney', 'Kidney', 'Z 160–199', '0.64618', '0.12771', '61.317%', '68.295%'],
  ['cos', 'COS-7', 'Y 160–199', '0.00413', '0.07157', '19.777%', '0.209%'],
  ['hela', 'HeLa', 'External · 256³', '0.06527', '0.12226', '52.898%', '3.478%']
]

function plate(id, alt, number, caption) {
  return `<figure><div class="ns-photo"><img src="./shots/${id}.webp" alt="${alt}"></div>
    <figcaption><span>Fig. ${number}</span>${caption}</figcaption></figure>`
}

export function study(root) {
  root.innerHTML = `<article class="nf-study">
    <div class="ns-wrap">
      <div class="ns-byline"><span>Nanoform &nbsp; / &nbsp; Case study</span><span>Revo &nbsp; · &nbsp; MitoBench 03</span></div>
      <h1>What the model <i>missed</i></h1>
      <p class="ns-lead">Can a model trained on two electron microscopy volumes find mitochondria in a third? On an independent HeLa sample, it missed <b>96.5%</b> of the annotated mitochondrial voxels.</p>
      <div class="ns-links"><a href="#study-results">Read the results ↓</a><a href="?view=errors&sample=hela">Inspect HeLa ↗</a></div>
      ${plate('atlas','Nanoform atlas showing annotated geometry alongside a registered electron microscopy slice','01','The reference atlas. Each colored surface comes from an annotation. Moving the slice lets you check the reconstruction against the underlying electron micrograph.')}
      <div class="ns-part"><div class="ns-label">01 / Geometry</div><div>
        <h2>Start with a physical scale</h2>
        <p>Two cubes measure 800 nm on each side. They look comparable at first. But the mouse kidney image was sampled every 8 nm, while the COS-7 image was sampled every 2 nm.</p>
        <p>To align images with the 4 nm annotation grids, the pipeline repeated kidney intensities along each axis and averaged blocks of eight COS-7 voxels. This preserves registration. It cannot recover detail the microscope never recorded.</p>
        <p>The browser loads precomputed meshes at two detail levels and grayscale data in 16-plane chunks. Measurements use the source masks and full marching-cubes surfaces. A cut at the edge of a crop creates an artificial cap, so even a closed mesh can represent only part of an organelle. Neighbor distances describe geometry alone.</p>
        <div class="ns-links"><a href="?sample=crop162">Explore kidney ↗</a><a href="?sample=cos">Explore COS-7 ↗</a></div>
      </div></div>
      <div class="ns-part"><div class="ns-label">02 / Selection</div><div>
        <h2>Freeze the decision</h2>
        <p>A 3D convolutional model learned from regions of both CellMap crops. Two runs on a Tesla T4 used 200 steps each and positive-class weights of 1 and 6. Mean Dice across two internal validation regions determined the model and threshold.</p>
        <p>The unit-weight model at probability ≥ 0.75 scored <b>0.31921</b> on that internal average. The two scores already differed sharply, with kidney at 0.63003 and COS-7 at 0.00838.</p>
        <p>Weights and threshold were then locked. A CPU replay reproduced the saved internal masks exactly across 2,112,000 voxels. That checked the implementation. Testing transfer required a new specimen.</p>
      </div></div>
      <div class="ns-part" id="study-results"><div class="ns-label">03 / Evaluation</div><div>
        <h2>Only one unseen source</h2>
        <p>The kidney and COS-7 rows cover separate slabs of the same specimens used in training. Both slabs had been scored in earlier work. Only HeLa came from an independent source, with no role in training or selection.</p>
      </div></div>
      <div class="ns-results">
        <div class="ns-head"><span>Region</span><span>Dice</span><span>All-positive</span><span>Precision</span><span>Recall</span></div>
        ${cohorts.map(([key,name,box,dice,base,precision,recall])=>`<a href="?view=errors&sample=${key}">
          <span>${name} ↗<small>${box}</small></span>
          ${[dice,base,precision,recall].map((v,i)=>`<span><small>${['Dice','All-positive','Precision','Recall'][i]}</small>${v}</span>`).join('')}
        </a>`).join('')}
      </div>
      <p class="ns-note">Dice measures overlap from 0 to 1. The all-positive column shows Dice if every voxel were labeled mitochondrial. Select a row to inspect the corresponding errors.</p>
      <div class="ns-callout"><em>37,991</em> of 1,092,349 annotated mitochondrial voxels were detected in HeLa.</div>
      ${plate('hela','HeLa error viewer comparing the electron micrograph, annotation and frozen prediction','02','The independent HeLa volume. About half of the predicted foreground was correct, yet the model labeled just 0.428% of the volume against 6.511% in the annotation.')}
      <div class="ns-part"><div class="ns-label">04 / Interpretation</div><div>
        <h2>Why the gap matters</h2>
        <p>Both COS-7 and HeLa scored below the all-positive baseline. The model missed 1,054,358 annotated voxels on HeLa alone. These results rule out a claim of reliable transfer from this experiment.</p>
        <p>HeLa retained its native 15 nm sampling and used intensity statistics pooled from the training regions. The same 21-voxel field of view spans 315 nm here, compared with 84 nm on the CellMap grids. Sample type, intensity and annotation practice also changed. This test cannot isolate the cause.</p>
        <p>The HeLa mask merges 68 instance IDs into one foreground class. Scores measure voxel overlap, not how many individual mitochondria were found. Nearby voxels are correlated, and one external volume cannot estimate population performance. Any further tuning would need a fresh independent test.</p>
        <div class="ns-links"><a href="?view=errors&sample=hela">Examine the errors ↗</a></div>
      </div></div>
      <div class="ns-part ns-sources"><div class="ns-label">05 / Sources</div><div>
        <h2>Data &amp; credit</h2>
        <p>CellMap Project Team et al., Janelia Research Campus · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Adapted through cropping, grid alignment, binary masking, surface extraction and prediction overlays.</p>
        <p>Mouse kidney 162 &nbsp; <a href="https://doi.org/10.25378/janelia.16913035.v2">EM</a> · <a href="https://doi.org/10.25378/janelia.24247258.v1">Annotations</a><br>
        COS-7 234 &nbsp; <a href="https://doi.org/10.25378/janelia.24943716.v1">EM</a> · <a href="https://doi.org/10.25378/janelia.24256111.v1">Annotations</a></p>
        <p>K. Narayan and R. W. Conrad · <a href="https://doi.org/10.6019/EMPIAR-10982">EMPIAR-10982</a> · <a href="https://www.ebi.ac.uk/empiar/policies/">CC0</a>. HeLa benchmark, merged labels and prediction overlays. The <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9883049/">benchmark paper</a> documents isotropic spacing.</p>
      </div></div>
    </div>
  <div class="ns-links"><a download href="./frozen/t4.json">T4 experiment ↓</a><a download href="./frozen/report.json">Frozen scores ↓</a><a download href="./frozen/PROTOCOL.md">Protocol ↓</a></div></article>`
  root.querySelectorAll('.nf-study img').forEach(img=>{
    const hide=()=>{img.closest('figure').hidden=true}
    img.onerror=hide
    if(img.complete && !img.naturalWidth) hide()
  })
}
