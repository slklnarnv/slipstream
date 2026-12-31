import {scenarios,bindingLimit} from './window.mjs'
import {dateKey} from './ride.mjs'

export function openArrival({data,day,now,title,pace,limits,recorded=false}) {
  const zone=data.weather[0].timezone
  const solve=scenarios(data,day,now)
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
  const time=t=>clock.format(t)
  const end=t=>time(Math.ceil(t/60000)*60000)+(dateKey(t,zone)!==day?' +1':'')
  const tag=(v,label)=>'<option value="'+v+'">'+label+'</option>'
  const numbers=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i)
  const speedOptions=max=>numbers(10,max).map(v=>tag(v,v+' km/h')).join('')
  const hours=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
  const dialog=document.createElement('dialog')
  dialog.className='arrivalBoard'
  dialog.setAttribute('aria-labelledby','abTitle')
  dialog.innerHTML=`
    <div class="abHead"><div><b id="abTitle"></b><div id="abMeta"></div></div>
    <button id="abClose" aria-label="Close arrival planner">Close ×</button></div>
    <div class="abFields">
      <label>Arrive by<select id="abBy">${numbers(0,95).map(i=>tag(i*15,hours(i*15))).join('')}</select></label>
      <label>Usual pace<select id="abFast">${speedOptions(40)}</select></label>
      <label>If slower<select id="abSlow"></select></label>
      <label>Peak rain<select id="abRain">${tag(100,'Any')+[80,60,40,20].map(n=>tag(n,'≤ '+n+'%')).join('')}</select></label>
      <label>Gusts<select id="abGust">${tag(0,'Any')+[40,30,20].map(n=>tag(n,'≤ '+n+' km/h')).join('')}</select></label>
      <label>Light<select id="abLight">${tag(0,'Any')+tag(1,'Daylight')}</select></label>
    </div>
    <div class="abSummary">
      <div id="abPick" aria-live="polite"></div>
      <div class="abRoute">
        <div id="abTrack"></div>
        <div class="abRead"><div class="abPace"><b id="abCurrent"></b><select id="abTrial" aria-label="Inspect speed"></select></div><p id="abWhy"></p>
        <div id="abProbe"></div><div id="abTape"></div>
        <input id="abIndex" type="range" aria-label="Inspect checkpoint" min="0" max="12" step="1">
        <div class="abEnds"><span>Start</span><span id="abMetric">Rain at 13 checkpoints</span><span>Finish</span></div></div>
      </div>
    </div>
    <div class="abStrip"><b>Inspect a departure</b><span id="abCount"></span></div>
    <div id="abHours"></div>
    <p id="abNote"></p>
    <details><summary>How this works</summary><p>We check hourly starts on this date. Each whole speed from the slower pace to your usual pace is a separate constant-speed trip with no stops. Every trip must arrive by the deadline on the same local date and meet every limit at the nearest weather hour for all 13 points. Arrivals round up to the minute. Repeated departures show their offsets. A repeated deadline means its first occurrence. The hour label shows one failure, checking slower rides first. Change the inspection speed to compare rides. No terrain adjustment or uncertainty guarantee. Close to return to the score view. These controls only apply here.</p></details>`
  document.body.append(dialog)
  const get=id=>dialog.querySelector('#ab'+id)
  get('Title').textContent=title
  get('Meta').textContent='Slipstream · '+day+' · '+zone+' · '+data.distance.toFixed(1)+' km'+(recorded?' · Recorded forecast':'')
  get('By').value=840
  get('Fast').value=pace
  get('Slow').innerHTML=speedOptions(pace)
  get('Slow').value=pace
  get('Rain').value=limits.rain
  get('Gust').value=Number.isFinite(limits.gust)?limits.gust:0
  get('Light').value=Number(limits.daylight)
  get('Close').onclick=()=>dialog.close()
  dialog.onclose=()=>dialog.remove()
  const points=data.points||data.samples
  const project=([lat,lon])=>[lon*Math.cos(points[0][0]*Math.PI/180),-lat]
  const box=points.map(project).reduce(([a,b,c,d],[x,y])=>[Math.min(a,x),Math.min(b,y),Math.max(c,x),Math.max(d,y)],[Infinity,Infinity,-Infinity,-Infinity])
  const [x,y,X,Y]=box
  const scale=Math.min(180/Math.max(X-x,1e-8),200/Math.max(Y-y,1e-8))
  function xy(point){
    const [a,b]=project(point)
    return [112+(a-(X+x)/2)*scale,118+(b-(Y+y)/2)*scale]
  }
  get('Track').innerHTML='<svg viewBox="0 0 224 236" aria-label="Route outline" role="img"><polyline points="'+points.map(p=>xy(p).join(',')).join(' ')+'" fill="none" stroke="#2855cf" stroke-linejoin="round" stroke-width="4"/>'+
    data.samples.map(p=>{const [a,b]=xy(p);return '<circle cx="'+a+'" cy="'+b+'" r="4" stroke="#2855cf" stroke-width="2" fill="white"/>'}).join('')+
    [0,12].map(i=>{const [a,b]=xy(data.samples[i]);return '<text x="'+(a+(a>110?-22:12))+'" y="'+(b+5)+'" fill="#102951" font-size="16" font-weight="750">'+(i?'B':'A')+'</text>'}).join('')+
    '<g id="abDot"><circle r="16" fill="#144fff33"/><circle r="9" fill="#1543dc" stroke="white" stroke-width="3"/></g></svg><small>'+(data.points?'Route outline':'13-point sketch')+'</small>'
  let result,shown,opts,labels
  const km=i=>(i*data.distance/12).toFixed(1)+' km'
  function probe(i){
    if(!shown?.ride)return
    const p=shown.ride.parts[i]
    get('Dot').style.transform='translate('+xy(data.samples[i]).join('px,')+'px)'
    get('Index').value=i
    get('Probe').textContent=km(i)+' · '+time(p.when)+' · '+p.rain+'% rain · '+p.gust.toFixed(1)+' km/h gusts'+(!p.day?' · Dark':'')
    get('Index').setAttribute('aria-valuetext',get('Probe').textContent)
    Array.from(get('Tape').children).forEach((e,j)=>e.classList.toggle('active',i===j))
  }
  get('Index').oninput=e=>probe(+e.target.value)
  function inspect(row,pace=row.failure?.pace??opts.slow){
    shown=row.rides.find(x=>x.pace===pace)
    const f=shown.failure
    const trial=get('Trial')
    trial.innerHTML=row.rides.map(x=>tag(x.pace,x.pace+' km/h · '+(x.failure?.type||'Fits'))).join('')
    trial.value=pace
    trial.onchange=()=>inspect(row,+trial.value)
    trial.disabled=row.rides.length===1
    for(const [i,b] of Array.from(get('Hours').children).entries())
      b.setAttribute('aria-pressed',String(result.rows[i]===row))
    get('Current').textContent=labels.get(row.start)+' · '+(f?f.type:row===result.latest?'Latest match':'Fits at this pace')
    const missing=f?.type==='Missing data'
    get('Index').disabled=missing
    get('Dot').style.display=missing?'none':''
    get('Tape').replaceChildren()
    get('Probe').textContent=''
    if(missing){
      get('Metric').textContent='Incomplete forecast'
      get('Why').textContent='Missing weather at '+f.pace+' km/h. This hour cannot be checked.'
      shown=null
      return
    }
    const r=shown.ride
    const p=f&&r.parts[f.index]
    const peak=r.parts.findIndex(q=>q.rain===r.rain)
    get('Why').textContent=!f?'Arrive by '+end(r.end)+'. Peak rain '+r.rain+'% and gusts '+r.gust.toFixed(1)+' km/h on this ride.':
      f.type==='Late'?'Arrival at '+end(r.end)+' misses '+hours(opts.by)+'.':
      (f.type==='Rain'?p.rain+'% rain exceeds '+opts.rain+'%':f.type==='Gusts'?'First crossing · '+p.gust.toFixed(1)+' km/h gusts exceed '+opts.gust+' km/h':'Dark at the matched hour')+
        ' at '+km(f.index)+' around '+time(p.when)+'.'+(f.late?' Also late.':'')
    const metric=f?.type==='Gusts'?'Gusts':f?.type==='Dark'?'Darkness':'Rain'
    get('Metric').textContent=metric+' at 13 checkpoints'
    r.parts.forEach((p,i)=>{
      const b=document.createElement('button')
      const [value,over,desc]=metric==='Gusts'?[p.gust/Math.max(r.gust,1),p.gust>opts.gust,p.gust.toFixed(1)+' km/h gusts']:
        metric==='Darkness'?[Number(!p.day),!p.day,p.day?'Daylight':'Dark']:[p.rain/100,p.rain>opts.rain,p.rain+'% rain']
      b.style.setProperty('--height',Math.max(3,value*52)+'px')
      b.className=over?'over':''
      b.title=km(i)+' · '+time(p.when)+' · '+desc
      b.setAttribute('aria-label',b.title)
      b.onclick=()=>probe(i)
      get('Tape').append(b)
    })
    probe(f?.index??peak)
  }
  function refresh(){
    opts={by:+get('By').value,fast:+get('Fast').value,slow:+get('Slow').value,rain:+get('Rain').value,gust:+get('Gust').value||Infinity,daylight:!!+get('Light').value}
    result=solve(opts)
    const {rows,fits,latest}=result
    const n=opts.fast-opts.slow+1
    const long=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit',timeZoneName:'shortOffset'})
    labels=new Map(rows.map(r=>[r.start,rows.some(q=>q!==r&&time(q.start)===time(r.start))?long.format(r.start):time(r.start)]))
    const cap=latest?.rides[0].ride
    const worst=latest&&Math.max(...latest.rides.map(x=>x.ride.gust))
    const trigger=latest&&rows[rows.indexOf(latest)+1]
    const reason=trigger?.failure
    const message=reason?labels.get(trigger.start)+' '+({Rain:'breaks your rain limit',Gusts:'breaks your gust limit',Dark:'includes darkness',Late:'arrives too late','Missing data':'has missing data'})[reason.type]+'.':''
    let nearest
    let recovery='No start meets all conditions. Try another date.'
    if(result.invalidDeadline)recovery='This local time does not exist on this date. Change the deadline.'
    else if(!latest){
      const bound=bindingLimit(solve,opts)
      if(bound) {
        nearest=rows.find(r=>r.start===bound.start)
        const start=labels.get(bound.start)
        if(bound.key==='gust')recovery='Lowest peak across all tested speeds is '+bound.value.toFixed(1)+' km/h at a '+start+' start. Your cap is '+opts.gust+' km/h.'
        if(bound.key==='rain')recovery='The lowest peak rain chance is '+bound.value+'% at a '+start+' start. Your cap is '+opts.rain+'%.'
        if(bound.key==='daylight')recovery='The '+start+' start meets every limit except daylight.'
        if(bound.key==='by')recovery='Earliest arrival across the pace range is '+end(bound.value)+' with a '+start+' start.'
      }
    }
    get('Pick').innerHTML=latest?
      '<span>Latest start</span><strong>'+labels.get(latest.start)+'</strong><b>Arrive '+(n>1?end(latest.rides.at(-1).ride.end)+' – ':'')+end(cap.end)+'</b><p>'+message+'</p>'+
      (worst>=40?'<em>Gusts up to '+worst.toFixed(1)+' km/h</em>':latest.rides.some(x=>x.ride.dark)?'<em>Includes darkness</em>':''):
      '<span>Latest start</span><strong class="empty">No match</strong><p>'+recovery+'</p>'
    get('Count').textContent=fits.length+' of '+rows.length+' starts fit · '+n+(n===1?' pace':' paces')
    get('Hours').replaceChildren()
    rows.forEach(row=>{
      const b=document.createElement('button')
      b.className=row===latest?'latest':row.failure?'miss':'fit'
      b.innerHTML='<b>'+labels.get(row.start)+'</b><small>'+(row===latest?'Latest':row.failure?.type||'Fits')+'</small>'
      b.onclick=()=>inspect(row)
      get('Hours').append(b)
    })
    get('Note').textContent='Each start must work at '+(n===1?opts.fast+' km/h':'every whole speed from '+opts.slow+' to '+opts.fast+' km/h')+'. Hourly weather, constant speed, no stops. Check local warnings before riding.'
    if(result.invalidDeadline){
      get('Hours').replaceChildren()
      get('Current').textContent='Choose a valid local deadline.'
      for(const id of ['Why','Probe','Tape','Metric','Trial'])get(id).replaceChildren()
      get('Index').disabled=true
      get('Dot').style.display='none'
      return
    }
    if(rows.length)inspect(latest||nearest||rows.findLast(r=>r.failure?.type!=='Late'&&r.rides.length)||rows[0])
    else get('Current').textContent='No starts left on this date.'
  }
  get('Fast').onchange=()=>{
    const slow=+get('Slow').value, fast=+get('Fast').value
    get('Slow').innerHTML=speedOptions(fast)
    get('Slow').value=Math.min(slow,fast)
  }
  dialog.onchange=e=>{if(e.target.closest('.abFields'))refresh()}
  refresh()
  dialog.showModal()
}
