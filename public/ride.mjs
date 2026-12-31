const rad = Math.PI / 180
export function bearing(a, b) {
  return Math.atan2((b[1] - a[1]) * Math.cos(a[0] * rad), b[0] - a[0]) / rad
}
export function exposure(speed, from, heading) {
  return speed * Math.cos((from - heading) * rad)
}
const calendar = new Map()
export function dateKey(ts, zone) {
  if (!calendar.has(zone)) calendar.set(zone,new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: zone,
  }))
  return calendar.get(zone).format(ts)
}
export function choices(data, pace, now = Date.now()) {
  const { weather, samples, distance } = data
  const duration = (distance / pace) * 3600000
  const list = []
  for (const unix of weather[0].hourly.time) {
    const start = unix * 1000
    if (start < now) continue
    const parts = weather.map(({ hourly: h }, i) => {
      const when = start + (duration * i) / (samples.length - 1)
      const j = Math.round((when / 1000 - h.time[0]) / 3600)
      if (
        ![
          'temperature_2m',
          'wind_direction_10m',
          'wind_speed_10m',
          'precipitation_probability',
          'wind_gusts_10m',
          'is_day',
        ].every((k) => Number.isFinite(h[k]?.[j]))
      )
        return null
      const from = h.wind_direction_10m[j],
        wind = h.wind_speed_10m[j]
      const heading = bearing(samples[Math.max(0, i - 1)], samples[Math.min(i + 1, samples.length - 1)])
      const head = exposure(wind, from, heading),
        gust = h.wind_gusts_10m[j],
        rain = h.precipitation_probability[j],
        temp = h.temperature_2m[j],
        day = h.is_day[j]
      const cost =
        rain * 0.38 +
        Math.max(0, head) * 1.35 +
        Math.max(0, gust - 24) * 0.55 +
        Math.max(0, 9 - temp, temp - 26) * 1.2 +
        (day ? 0 : 38)
      return { head, gust, wind, from, rain, temp, day, when, cost }
    })
    if (parts.some((p) => !p)) continue
    const avg = (k) => parts.reduce((s, p) => s + p[k], 0) / parts.length
    const peak = (k) => Math.max(...parts.map((p) => p[k]))
    const score = Math.max(0, 100 - avg('cost') * 0.8 - peak('cost') * 0.2)
    list.push({
      start,
      end: start + duration,
      score,
      parts,
      rain: peak('rain'),
      gust: peak('gust'),
      head: avg('head'),
      temp: avg('temp'),
      dark: parts.some((p) => !p.day),
      date: dateKey(start, weather[0].timezone),
    })
  }
  return list
}
export const best = (rows) => rows.reduce((a, b) => (b.score > a.score ? b : a))
export function gpx(data) {
  const title = [data.a.name, data.b.name]
    .join(' to ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return (
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Slipstream" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>' +
    title +
    '</name><trkseg>' +
    data.points.map(([lat, lon]) => '<trkpt lat="' + lat + '" lon="' + lon + '"/>').join('') +
    '</trkseg></trk></gpx>'
  )
}

// Hard limits precede ranking. Never silently relax a rider's constraints.
export function matches(row, {rain = 100, gust = Infinity, daylight = false} = {}) {
  return Number.isFinite(row.rain) && row.rain <= rain &&
    Number.isFinite(row.gust) && row.gust <= gust && (!daylight || row.dark === false)
}
export function pick(rows, limits) {
  const eligible = rows.filter(row => matches(row, limits))
  return eligible.length ? best(eligible) : null
}
