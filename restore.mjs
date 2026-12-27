// The release stores immutable demo inputs once, under dist/.
import {cpSync,existsSync,mkdirSync} from 'node:fs'
for (const dir of ['data','shots','frozen']) if(!existsSync('public/'+dir)) cpSync('dist/'+dir,'public/'+dir,{recursive:true})
mkdirSync('public/licenses',{recursive:true})
cpSync('licenses','public/licenses',{recursive:true})
