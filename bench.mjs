import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
try{
  console.log('Chromium',browser.version())
  for(const sample of ['crop162','cos']){
    const times=[]
    for(let run=0;run<3;run++){
      const page=await browser.newPage({viewport:{width:1280,height:800}})
      const start=performance.now()
      await page.goto((process.env.URL||'http://127.0.0.1:4173/')+'?sample='+sample)
      await page.waitForSelector('#renderer:not(:empty)')
      await page.waitForSelector('#enlarge:enabled')
      times.push(Math.round(performance.now()-start))
      await page.close()
    }
    console.log(sample,times,'median ms',[...times].sort((a,b)=>a-b)[1])
  }
}finally{await browser.close()}
