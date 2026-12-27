import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const report=JSON.parse(fs.readFileSync('dist/frozen/report.json'))
const url=process.env.URL||'http://127.0.0.1:4173/'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:1500,height:980},reducedMotion:'reduce'})
const errors=[]
p.on('pageerror',e=>errors.push(String(e)))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const check=async()=>assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
for(const k of ['hela','kidney','cos']){
 const start=Date.now()
 await p.goto(url+'?view=errors&sample='+k)
 await p.waitForSelector('#ev-dice')
 console.log(k,Date.now()-start,'ms')
 assert.equal(await p.innerText('#ev-dice'),report.results[k].model.dice.toFixed(5))
 await check()
 if(k==='hela')await p.screenshot({path:'/tmp/helaWork.png'})
 for(const mode of ['em','gt','pred','errors'])await p.click('[data-overlay='+mode+']')
 const c=p.locator('canvas[data-plane=xy]')
 await c.press('ArrowRight')
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#ev-export')])
 const data=JSON.parse(fs.readFileSync(await dl.path()))
 assert.deepEqual(data.results,report.results[k])
 assert.equal(data.probe.indicesXYZ[0],k==='hela'?129:101)
 if(k==='hela')continue
 await p.click('#ev-atlas')
 await p.waitForSelector('#orthos-toggle')
 await p.click('#orthos-toggle')
 await p.waitForSelector('#orthos canvas')
 await p.locator('#orthos canvas').first().press('ArrowRight')
 await p.locator('#stage canvas').press('ArrowLeft')
 await p.click('#review-nav')
 await p.waitForSelector('#ev-dice')
 assert.match(await p.innerText('#ev-voxel'),/X 102/)
}
for(const width of [1500,390]){
 await p.setViewportSize({width,height:900})
 await p.goto(url+'?view=study')
 await p.waitForSelector('.nf-study')
 if(!process.env.FIRST)await p.waitForFunction(()=>[...document.querySelectorAll('.nf-study figure img')].filter(i=>i.naturalWidth>0).length===2)
 await check()
 await p.screenshot({path:'/tmp/study'+width+'.png'})
 await p.goto(url+'?view=errors&sample=hela')
 await p.waitForSelector('#ev-dice')
 await check()
}
assert.deepEqual(errors,[])
await p.route('**/kidney.bin',r=>r.fulfill({body:'invalid'}),{times:1})
await p.goto(url+'?view=errors&sample=kidney')
await p.click('#ev-retry')
await p.waitForSelector('#ev-dice')
await p.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...args){if(t==='webgl2')return null;return g.call(this,t,...args)}})
await p.goto(url+'?sample=cos')
await p.waitForSelector('#stage[data-renderer=software] canvas')
console.log('PASS',errors)
}finally{await browser.close()}
