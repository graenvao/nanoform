import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:390,height:844}})
  await p.goto((process.env.URL||'http://127.0.0.1:4173/')+'?sample=crop162')
  await p.waitForSelector('#renderer:not(:empty)')
  await p.click('[data-mode=morphology]')
  await p.selectOption('#region','endo')
  const m=JSON.parse(fs.readFileSync('public/data/crop162/manifest.json'))
  const profile=m.layers.find(l=>l.id==='endo').distribution.depthVoxels
  await p.click('#peak')
  await p.waitForSelector('#enlarge:enabled')
  assert.equal(+await p.inputValue('#z'),profile.indexOf(Math.max(...profile)))
  assert.equal(await p.getAttribute('[data-id=endo]','aria-pressed'),'true')
  assert.equal(await p.getAttribute('#contour','aria-pressed'),'true')
  await p.click('[data-mode=proximity]')
  await p.click('#matrix')
  assert.ok(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth))
  console.log('Passed mobile profile peak and matrix width')
}finally{await browser.close()}
