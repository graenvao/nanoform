import assert from 'node:assert/strict'
import {readFileSync, readdirSync, statSync, existsSync} from 'node:fs'
import {join, resolve} from 'node:path'
const root = resolve('dist')
const html = readFileSync(join(root,'index.html'),'utf8')
for (const attr of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
  const url = attr[1]
  if (/^(?:https?:|data:|mailto:|\?|#)/.test(url)) continue
  assert(!url.startsWith('/'), 'Root-absolute reference: '+url)
  if (url === './') continue
  assert(existsSync(join(root,url)), 'Missing asset: '+url)
}
for (const key of ['crop162','cos','demo']) {
  const dir = join(root,'data',key)
  assert(existsSync(join(dir,'manifest.json')), key)
  assert.ok(readdirSync(dir).some(f=>f.endsWith('.bin')), key)
}
const frozen=join(root,'frozen')
const dims={kidney:200*200*40,cos:200*200*40,hela:256**3}
for (const [k,voxels] of Object.entries(dims))
  assert.equal(statSync(join(frozen,k+'.bin')).size,2*voxels,k)
for (const name of ['report.json','t4.json','manifest.json','PROTOCOL.md','RESULTS.md'])
  assert.ok(existsSync(join(frozen,name)),name)
for (const name of ['atlas.webp','hela.webp'])
  assert.ok(statSync(join(root,'shots',name)).size>10000,name)
for (const name of ['three.txt','manrope.txt','ibm-plex-mono.txt','lucide.txt'])
  assert.ok(statSync(join(root,'licenses',name)).size>1000,name)
console.log('Release artifact: relative links, local files, 19,977,216 frozen voxels and attribution assets verified')
