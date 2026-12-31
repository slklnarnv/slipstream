// Combined with ride.mjs and recorded data by replay.mjs. No network access.
const el = id => document.getElementById(id)
const labels = records.map(r=>r.points?r.a.name+' → '+r.b.name:'Amsterdam → Utrecht')
const pretty = (date,zone) => new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:zone})
const opt = (value,text) => '<option value="'+value+'">'+text+'</option>'
el('route').innerHTML = records.map((r,i)=>opt(i,labels[i]+' · '+pretty(r.at,'UTC')+' '+new Date(r.at).toISOString().slice(11,16)+' UTC')).join('')
el('rain').innerHTML = opt(100,'Any')+[80,60,40,20].map(n=>opt(n,'≤ '+n+'%')).join('')
el('gust').innerHTML = opt(0,'Any')+[40,30,20].map(n=>opt(n,'≤ '+n+' km/h')).join('')
el('light').innerHTML = opt(0,'Any')+opt(1,'Daylight')
let rideData, zone, routeRows, townRows, selected
const time = t => new Date(Math.round(t/60000)*60000).toLocaleTimeString('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit'})
const limits = () => ({rain:+el('rain').value,gust:+el('gust').value||Infinity,daylight:el('light').value==='1'})
function loadRide(){
  const i=+el('route').value
  selected=null
  rideData=records[i]
  el('export').hidden=!rideData.points
  zone=rideData.weather[0].timezone
  el('title').textContent=labels[i]
  el('stamp').textContent= (rideData.distance).toFixed(1)+' km · '+zone+' · Captured '+new Date(rideData.at).toISOString().slice(0,16).replace('T',' ')+' UTC'
  el('calls').textContent=rideData.trace ? 'Recorded MCP observations · '+el('stamp').textContent+'\n'+rideData.trace.map(t=>[t.name,t.route||'3 services',t.cached?'cached':t.status||(t.ok?'OK':'failed'),t.tries&&t.tries+'×',t.ms!=null&&t.ms+' ms'].filter(Boolean).join(' · ')).join('\n') : 'December 30 observations and provider routes are in docs/observations.json.'
  const track=rideData.points||rideData.samples
  const xy=track.map(([y,x])=>[x*Math.cos(track[0][0]*Math.PI/180),-y])
  const bounds=k=>Math.min(...xy.map(p=>p[k]))
  const scale=Math.min(...[0,1].map(k=>250/Math.max(1e-9,Math.max(...xy.map(p=>p[k]))-bounds(k))))
  const left=bounds(0),up=bounds(1)
  const points=xy.map(([x,y])=>[25+(x-left)*scale,25+(y-up)*scale].join(',')).join(' ')
  el('map').innerHTML='<svg id="track" viewBox="0 0 300 300" aria-label="Recorded path" role="img"><polyline fill="none" stroke="#2658ed" stroke-width="3" points="'+points+'"/></svg><b>'+track.length+(rideData.points?' track points':' sample locations · schematic only')+'</b>'
  recalc()
}
function recalc(){
  const v=+el('pace').value
  el('speed').textContent=v+' km/h'
  const all=choices(rideData,v,rideData.at)
  const town=choices({...rideData,weather:rideData.weather.map(()=>rideData.weather[0])},v,rideData.at)
  const days=[...new Set(all.map(r=>r.date))]
  const day=el('date').value||'2027-01-01'
  el('date').innerHTML=days.map(d=>opt(d,pretty(all.find(r=>r.date===d).start,zone))).join('')
  el('date').value=days.includes(day)?day:days[0]
  routeRows=all.filter(r=>r.date===el('date').value)
  townRows=town.filter(r=>r.date===el('date').value)
  selected=pick(routeRows,limits())||routeRows.find(r=>r.start===selected?.start)||routeRows[0]
  render()
}
function render(){
  const f=limits(), winner=pick(routeRows,f),town=pick(townRows,f),s=selected
  const atTown=town&&routeRows.find(r=>r.start===town.start)
  const inspect=r=>'<button data-time="'+r.start+'">Inspect '+time(r.start)+'</button>'
  const comparison=town?'At <b>'+time(town.start)+'</b>, the town forecast peaks at <b>'+town.rain+'%</b>. Along the route it reaches <b>'+atTown.rain+'%</b>.':'No town-only match.'
  el('pick').innerHTML='<div class="flag">Full route · '+(winner?'Top match':'Review limits')+'</div><div class="time">'+(winner?time(winner.start):'No match')+'</div><p>'+
    (winner?'Peak rain <b>'+winner.rain+'%</b> · Gusts <b>'+winner.gust.toFixed(1)+' km/h</b>':'No hour meets every limit. Relax one or try another date.')+
    '</p><hr><div class="flag">Town over time · '+(town?time(town.start):'No match')+'</div><p>'+comparison+'</p><div class="flex" style="margin-top:12px">'+
    (winner?inspect(winner):'')+(town&&town.start!==winner?.start?inspect(town):'')+'</div>'
  const compare=el('compare')
  compare.hidden=!winner||!town||winner.start===town.start
  if(!compare.hidden){
    const card=(title,r)=>'<div><b>'+title+' · '+time(r.start)+'</b>'+r.rain+'% rain · '+Math.abs(r.head).toFixed(1)+' km/h '+(r.head>=0?'headwind':'tailwind')+'<br>'+r.gust.toFixed(1)+' km/h gusts · '+r.parts.filter(p=>!p.day).length+' dark · '+r.score.toFixed(1)+'/100</div>'
    compare.innerHTML='<h2>Why the picks differ</h2><small>Peak rain and gusts · Average wind · Dark checkpoints</small><div class="flex">'+card('Town estimate',town)+card('Same start on route',atTown)+card('Route pick',winner)+'</div>'
  }
  const fail=[s.rain>f.rain&&'rain',s.gust>f.gust&&'gusts',s.dark&&f.daylight&&'darkness'].filter(Boolean)
  const end=time(s.end)+(dateKey(s.end,zone)!==s.date?' +1':'')
  el('heading').textContent=time(s.start)+' → '+end+' · '+(fail.length?'Outside limits':s===winner?'Top match':'Inspecting')
  el('score').textContent=s.score.toFixed(1)+' / 100'
  el('conditions').innerHTML=[[s.rain+'%','Peak rain'],[Math.abs(s.head).toFixed(1)+' km/h',s.head>=0?'Avg. headwind':'Avg. tailwind'],[s.gust.toFixed(1)+' km/h','Gusts'],[s.parts.filter(p=>!p.day).length+'/13','Dark hours']].map(([n,k])=>'<div><b>'+n+'</b><small>'+k+'</small></div>').join('')
  const alerts=[s.rain>=60&&'High rain chance',s.gust>=40&&'Strong gusts',s.dark&&'Dark checkpoints'].filter(Boolean)
  el('warning').textContent=fail.length?'Exceeds your limits · '+fail.join(', '):alerts.join(' · ')||'Check local warnings before riding.'
  el('profile').innerHTML=s.parts.map((p,i)=>'<div title="'+time(p.when)+' · '+p.rain+'%" class="'+(p.rain>f.rain?'hot':'')+'">'+p.rain+'%<i style="height:'+Math.max(2,p.rain*.81)+'px"></i><small>'+time(p.when)+'</small></div>').join('')
  el('peak').textContent='First peak at '+(s.parts.findIndex(p=>p.rain===s.rain)*rideData.distance/12).toFixed(1)+' km'
  const count=rows=>rows.filter(r=>matches(r,f)).length
  el('count').textContent='Within limits · Route '+count(routeRows)+'/'+routeRows.length+' · Town '+count(townRows)+'/'+townRows.length
  el('hours').innerHTML=routeRows.map(r=>'<button data-time="'+r.start+'" aria-pressed="'+(r===s)+'" aria-label="'+time(r.start)+' · '+(r===winner?'Top match':matches(r,f)?'Within limits':'Outside limits')+' · score '+r.score.toFixed(1)+'" class="'+(r===winner?'win':matches(r,f)?'':'miss')+'"><i style="--h:'+Math.max(6,r.score)+'%"></i>'+time(r.start).slice(0,2)+'</button>').join('')
  document.querySelectorAll('[data-time]').forEach(btn=>btn.onclick=()=>{
    const parent=btn.parentElement.id==='hours'?'hours':'pick'
    selected=routeRows.find(r=>r.start===+btn.dataset.time)
    render()
    el(parent).querySelector('[data-time="'+selected.start+'"]').focus({preventScroll:true})
  })
}
el('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([gpx(rideData)],{type:'application/gpx+xml'}))
  const a=document.createElement('a')
  a.href=url
  a.download='Slipstream-replay.gpx'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
el('arrive').onclick=()=>openArrival({data:rideData,day:el('date').value,now:rideData.at,title:el('title').textContent,pace:+el('pace').value,limits:limits(),recorded:true})
el('source').onclick=()=>{
  el('eRoute').textContent=el('title').textContent
  el('eDate').textContent=el('stamp').textContent
  const names=['Discover three services',rideData.a?.name,rideData.b?.name,'Bike route · '+rideData.points?.length+' points','Hourly forecast · 13 checkpoints']
  el('eSteps').replaceChildren()
  const lookups=rideData.trace?.slice(1,3)
  for(const [i,t] of (rideData.trace||[]).entries()){
    const item=document.createElement('div')
    item.innerHTML='<div class="row"><b><i>'+t.name+'</i>'+(i===1||i===2?'Town lookup '+i:names[i])+'</b><span>'+(t.status||'OK')+' · '+t.tries+'× · '+(t.ms/1000).toFixed(2)+' s</span></div>'
    if(t.route)item.appendChild(document.createElement('small')).textContent=t.route
    el('eSteps').append(item)
  }
  if(!lookups)el('eSteps').textContent=el('calls').textContent
  el('evidence').showModal()
}
el('eClose').onclick=()=>el('evidence').close()
el('route').onchange=loadRide
el('pace').oninput=recalc
for(const id of ['date','rain','gust','light'])el(id).onchange=recalc
el('reset').onclick=()=>{
  for(const id of ['rain','gust','light'])el(id).selectedIndex=0
  el('pace').value=22
  el('date').value='2027-01-01'
  recalc()
}
el('route').value='1'
loadRide()
if(location.hash==='#arrive')el('arrive').click()
