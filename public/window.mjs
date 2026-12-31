import {choices, dateKey} from './ride.mjs'

// Cache the expensive checkpoint matches while the rider experiments with limits.
export function scenarios(data, day, now) {
  const zone = data.weather[0].timezone
  const clock = new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
  const starts = data.weather[0].hourly.time.map(t=>t*1000)
    .filter(t=>t>=now && dateKey(t,zone)===day)
  // Interpret repeated deadlines as their first occurrence. A skipped local
  // deadline has no instant. Restrict the choices to real quarter hours.
  const deadlines = new Map()
  const anchor = data.weather[0].hourly.time.find(t=>dateKey(t*1000,zone)===day)
  if (anchor!=null) {
    for(let t=anchor*1000-26*3600000;t<=anchor*1000+26*3600000;t+=900000) {
      if(dateKey(t,zone)!==day)continue
      const [h,m]=clock.format(t).split(':').map(Number)
      const minute=h*60+m
      if (!deadlines.has(minute)) {
        const span=Math.min(15,1440-minute)
        for(let offset=0;offset<span;offset++)deadlines.set(minute+offset,t+offset*60000)
      }
    }
  }
  const cache = new Map()
  function at(speed) {
    if (!cache.has(speed)) {
      const rows = choices(data,speed,now).filter(r=>r.date===day)
      cache.set(speed,new Map(rows.map(r=>[r.start,r])))
    }
    return cache.get(speed)
  }
  return function solve({by,slow,fast,rain=100,gust=Infinity,daylight=false}) {
    if (![slow,fast,by].every(Number.isInteger)||slow<10||fast>40||slow>fast||by<0||by>=1440)
      throw new RangeError('Invalid ride window')
    const deadline=deadlines.get(by)
    const rows=starts.map(start=>{
      const rides=[]
      let failure=null
      for(let pace=slow;pace<=fast;pace++) {
        const ride=at(pace).get(start)
        const trial={pace,ride}
        rides.push(trial)
        if (!ride) trial.failure={type:'Missing data',pace}
        else {
          const index=ride.parts.findIndex(p=>p.rain>rain||p.gust>gust||(daylight&&!p.day))
          const late=deadline==null||ride.end>deadline
          if(index!==-1) {
            const p=ride.parts[index]
            trial.failure={type:p.rain>rain?'Rain':p.gust>gust?'Gusts':'Dark',pace,ride,index,late}
          } else if(late) trial.failure={type:'Late',pace,ride,index:ride.parts.length-1}
        }
        failure ??= trial.failure
      }
      return {start,rides,failure:failure||null}
    })
    const fits=rows.filter(r=>!r.failure)
    return {rows,fits,latest:fits.at(-1),invalidDeadline:deadline==null}
  }
}

// Hold every other constraint fixed. Tied minima use the latest departure.
export function bindingLimit(solve, options) {
  for (const [key,unbounded] of [['gust',Infinity],['rain',100],['daylight',false],['by',1439]]) {
    if (options[key]===unbounded) continue
    const {fits}=solve({...options,[key]:unbounded})
    if (!fits.length) continue
    if(key==='daylight') return {key,start:fits.at(-1).start}
    const candidates=fits.map(row=>({
      key,start:row.start,
      value:Math.max(...row.rides.map(({ride})=>key==='by'?ride.end:ride[key]))
    }))
    return candidates.reduce((a,b)=>a.value<b.value?a:b)
  }
  return null
}
