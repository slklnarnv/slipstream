import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const path = name => new URL(name,import.meta.url)
const read = name => readFileSync(path(name),'utf8').replaceAll('\r\n','\n')
const records=[JSON.parse(read('forecast-sample.json')),...JSON.parse(read('routes.json')),JSON.parse(read('validation.json'))]
const script = [
  "'use strict'",
  read('../public/ride.mjs').replace(/^export /gm,''),
  'const records = '+JSON.stringify(records).replaceAll('<','\\u003c'),
  ...['window','arrival'].map(name=>read('../public/'+name+'.mjs').replace(/^import .*$/gm,'').replace(/^export /gm,'')),
  read('lab.js')
].join('\n')
const hash=createHash('sha256').update(script).digest('base64')
const html=read('lab.html').replace('ARRIVALCSS',()=>read('../public/arrival.css')).replace('HASHHERE',hash).replace('SCRIPTHERE',()=>script)
if(process.argv.includes('--check'))assert.ok(html===read('replay.html'),'Regenerate with node docs/replay.mjs')
else writeFileSync(path('replay.html'),html)
