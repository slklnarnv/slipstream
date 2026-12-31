import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises'
import {split} from './server.mjs'
await mkdir('dist',{recursive:true})
const sources={
  'leaflet.js':'leaflet/dist/leaflet.js','leaflet.css':'leaflet/dist/leaflet.css',
  'icons.js':'lucide/dist/umd/lucide.min.js',
  'body.woff2':'@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
  'heading.woff2':'@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
}
for(const [name,path] of Object.entries(sources))await copyFile('node_modules/'+path,'dist/'+name)
for(const file of ['app.mjs','ride.mjs','arrival.mjs','window.mjs','style.css','arrival.css'])
  await copyFile('public/'+file,'dist/'+file)
const html=await readFile('public/index.html','utf8')
await writeFile('dist/index.html',html.replace('<html lang="en">','<html lang="en" data-hosted="true">'))
const sample=JSON.parse(await readFile('docs/routes.json','utf8'))[0]
sample.indices=split(sample.points,12).indices
sample.a.country=sample.b.country='The Netherlands'
sample.trace.forEach((r,i)=>{r.label=['Recorded discovery','Town lookup','Town lookup','Bike route','Weather at 13 points'][i]})
await writeFile('dist/sample.json',JSON.stringify(sample))
