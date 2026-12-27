import {directed} from './research.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const m=JSON.parse(fs.readFileSync('public/data/crop162/manifest.json'))
const r=directed(m,16)
assert.equal(r.length,42)
assert.equal(r.filter(v=>v.n>0).length,24)
assert.equal(r.find(v=>v.a==='mito'&&v.b==='er').n,3313)
assert.equal(r.find(v=>v.b==='mito'&&v.a==='er').n,3396)
assert.ok(directed(m,0).every(v=>v.below===v.pct))
assert.ok(directed(m,100).every(v=>v.above===v.pct))
for(let i=0;i<=100;i++)assert.ok(directed(m,i).every(v=>v.below<=v.pct&&v.pct<=v.above&&v.pct<=100))
console.log('Matrix thresholds 0–100 nm passed')
