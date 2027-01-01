// Optional offline regression for the exact Vercel build. Run node build-site.mjs first.
const {chromium}=require('playwright-core')
const {createServer}=require('node:http')
const {readFile}=require('node:fs/promises')
const {resolve,extname}=require('node:path')
const assert=require('node:assert/strict')
const records=require('../docs/routes.json')
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'}
async function main(){
  const {split}=await import('../server.mjs')
  const root=resolve(__dirname,'../dist')
  const server=createServer(async(req,res)=>{
    const requested=new URL(req.url,'http://127.0.0.1').pathname
    const file=resolve(root,'.'+(requested==='/'?'/index.html':requested))
    if(!file.startsWith(root+'/')&&!file.startsWith(root+'\\')){res.writeHead(400).end();return}
    try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port+'/'
  let browser
  try{
    browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
    for(const width of [1600,390,320]){
      const page=await browser.newPage({viewport:{width,height:900}})
      page.setDefaultTimeout(10000)
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      let apiCalls=0, sampleCalls=0, fail=false
      await page.route('**/*',route=>{
        const url=route.request().url()
        if(!url.startsWith(origin))return route.abort()
        if(url===origin+'sample.json')sampleCalls++
        if(url!==origin+'api/plan')return route.continue()
        apiCalls++
        if(fail)return route.fulfill({status:503,json:{error:'Service unavailable'}})
        const d=records[1]
        return route.fulfill({json:{...d,indices:split(d.points,12).indices}})
      })
      await page.clock.setFixedTime(new Date(records[0].at))
      await page.goto(origin)
      await page.waitForSelector('#arrive:enabled')
      assert.equal(apiCalls,0)
      assert.equal(sampleCalls,1)
      assert.match(await page.innerText('#sourceNote'),/Recorded ride/)
      if(process.env.PREVIEW_DIR)await page.screenshot({path:process.env.PREVIEW_DIR+'/startup-'+width+'.png'})
      await page.click('#demoStart')
      await page.waitForSelector('.abGuide')
      assert.match(await page.innerText('.abGuide'),/80%.*16 km\/h/s)
      const latest=()=>page.innerText('#abPick strong')
      assert.equal(await latest(),'12:00')
      if(process.env.PREVIEW_DIR)await page.screenshot({path:process.env.PREVIEW_DIR+'/guided-'+width+'.png'})
      await page.selectOption('#abRain','80')
      assert.equal(await latest(),'11:00')
      await page.selectOption('#abSlow','16')
      assert.equal(await latest(),'10:00')
      await page.selectOption('#abGust','40')
      assert.equal(await latest(),'No match')
      assert(await page.locator('dialog[open]').evaluate(x=>x.scrollWidth<=x.clientWidth))
      await page.click('#abClose')
      await page.fill('#from','Bengaluru')
      await page.fill('#to','Devanahalli')
      await page.click('#go')
      await page.waitForSelector('#sourceNote:text("Live forecast")')
      assert.equal(apiCalls,1)
      await page.fill('#to','Bengaluru')
      await page.click('#go')
      assert.match(await page.innerText('#error'),/different towns/)
      assert.equal(apiCalls,1)
      await page.click('#demoStart')
      await page.waitForSelector('.abGuide')
      assert.equal(await latest(),'12:00')
      assert.equal(await page.inputValue('#from'),'Amsterdam')
      assert.equal(await page.inputValue('#to'),'Utrecht')
      assert.equal(apiCalls,1)
      assert.equal(sampleCalls,3)
      await page.click('#abClose')
      fail=true
      await page.click('#go')
      await page.waitForSelector('#error:text("Previous route still shown")')
      assert.match(await page.innerText('#sourceNote'),/Recorded ride/)
      assert.equal(apiCalls,2)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.deepEqual(errors,[])
      await page.close()
      console.log(width,'hosted walkthrough passed; recorded mode never made live API calls')
    }
  }finally{try{await browser?.close()}finally{server.close()}}
}
main().catch(e=>{console.error(e);process.exitCode=1})
