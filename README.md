# Slipstream

**I need to cycle 43 km to Utrecht by 14:00. Can I leave at noon?**

At 22 km/h, yes, with two minutes to spare. But my last few kilometers have an 83% rain chance. And if I ride slower, the same forecast catches me even on an 11:00 start. Slipstream works backward from arrival and shows exactly where a plan falls apart.

**[Try Slipstream live — no login or download](https://slipstream-quackathon.vercel.app/) · [Watch the 103-second demo](docs/Slipstream-demo.mp4) · [Captions](docs/Slipstream.srt) · [Short write-up](docs/submission.md) · [Offline replay](docs/replay.html)**

The live planner opens with a recorded example. Select **Start walkthrough** to reset to the recorded Amsterdam ride and see three easy steps to reproduce the deadline decision without any live API call. Enter two towns and press **Plan route** to fetch a fresh route and forecast through Produck MCP. The API key remains server-side; the hosted demo limits public requests. Live forecasts were tested for Bengaluru → Devanahalli (42.8 km, Asia/Kolkata) and Kyoto → Osaka (51.5 km, Asia/Tokyo), as well as Amsterdam → Utrecht.

On GitHub, use **Download raw file** on the HTML or video page and open the saved file. The replay works without a server, key or network.

![Slipstream inspecting why the 11 o’clock ride misses the rain limit](docs/arrival.png)

## Reproduce the decision

Open the replay and choose **Arrive by**. Keep the default **31 Dec 05:35 UTC** recording. This example uses an Amsterdam → Utrecht forecast recorded **31 December 2026 at 05:35 UTC**, for a **1 January 2027** ride. Times are local to Amsterdam. Make these changes in order.

| Rider’s question | Control | Latest qualifying hourly start |
| --- | --- | --- |
| Can I arrive by 14:00? | Keep both speeds at 22 km/h | 12:00, arriving by 13:58 |
| What if my rain ceiling is 80%? | Peak rain ≤ 80% | 11:00. Inspect noon to see 83% at 39.6 km |
| What if I only manage 16 km/h? | If slower → 16 km/h | 10:00. Estimated arrival 11:58–12:43 |
| What if gusts above 40 km/h rule out a ride? | Gusts ≤ 40 km/h | No match. Even the lowest peak across tested speeds is 46.8 km/h |

**Why does 11:00 fail?** Before setting the gust ceiling, select 11:00 and switch the inspection speed between 22 and 16. At 16 km/h you reach the finish around 13:42 and the nearest hourly forecast is 83%. Scrub the 13 checkpoints to follow the conditions. Strong gusts still warrant caution at 10:00. Check current warnings and road access independently.

### What counts as a match

[The deadline solver](public/window.mjs) checks each remaining hourly start on the selected date at every whole speed in the chosen range. Each scenario holds speed constant. Checking only the endpoints can miss a shower in the middle. One late arrival, missing forecast or limit violation disqualifies the start. The latest passing start wins regardless of score. Earlier starts can also fail.

The deadline is on the same date in the departure town’s zone. We compare exact instants, round displayed arrival bounds up to the minute, use the first occurrence of a repeated deadline and reject skipped times. If nothing fits, we test removing one constraint at a time, holding the rest fixed, and show the first useful bound in gust, rain, daylight, deadline order. Rider limits never change automatically.

Close **Arrive by** to return to the separate score view. Arrival controls start with that view’s pace and limits each time. Use the score view for flexible rides, date selection and town comparisons. All results are estimates, with hourly samples, no stops and no terrain-based changes in pace. Rain means the highest individual checkpoint probability, not the chance of getting wet on the whole trip.

## Compare the forecasts

In the December 31 recording, the unrestricted score view at 22 km/h picks noon with town weather and 10:00 along the route. That change lowers peak rain chance from 83% to 47% but raises peak gusts from 42.1 to 49 km/h. For Bengaluru → Devanahalli both pick 07:00. The town comparison reuses the hourly forecast at the start for the same times and headings.

For a different result, select **Amsterdam · 30 Dec** at 22 km/h on January 1. Both score models choose 14:00. Set peak rain to 80% and only the route moves to 13:00. Peak rain falls from 88% to 77%, while average headwind rises from 8.8 to 12.7 km/h.

## Check the evidence

- The [original forecast](docs/forecast-sample.json) has 13 sample locations. Its path is schematic. [December 30 observations](docs/observations.json) summarize the original calls. [All eight original comparisons](docs/report.html) include a simpler departure snapshot. Without limits, town and route agree on five top hours, including all four full days.
- Select a **31 Dec** recording and expand **Route, scoring and Produck calls** to see the track, export GPX and inspect call outcomes. Two initial discovery runs returned 503 before provider execution. Separate reruns succeeded at 05:35 UTC. Both [05:35 UTC recorded responses](docs/routes.json) retain selected fields, including track geometry, hourly data and app-observed timings and attempts. These are successful reruns only. No raw sessions or independent certification.
- [Compare all four recordings](docs/matrix.md) across every available date, two speeds and five preferences. With the 80% limit, 17 pairs agree, 13 pick different hours, one has only a town match and one has neither. The cases overlap and include partial days. No observed outcomes or accuracy advantage are established.
- The video uses automated browser interactions, close-ups, captions and an AI-generated voice. The first 72 seconds replay the 05:35 UTC inputs. **01:12–01:36** shows a separate [live validation](docs/validation.json) at 10:33 UTC with accelerated loading and playback. One search and four executes completed on the first attempt. Open **Amsterdam → Utrecht · 31 Dec 10:33 UTC** to inspect that forecast. The 10:00 pick still holds with a 16–22 km/h range and 80% rain ceiling. Its highest gust across those speeds changed from 49.0 to 42.8 km/h, still over 40. The live planner uses the same arrival code. [Live planner screenshot](docs/ride.png). GPX exports from both full tracks were parsed and matched against all 870 and 670 coordinates respectively.
- With Node 22+ alone run `node docs/compare.mjs`, then `node docs/replay.mjs --check`, `node docs/report.mjs --check` and `node docs/matrix.mjs --check`. Omit `--check` to regenerate each artifact. All run inside `npm test`.

## Run the live planner locally

Use Node.js 22 or newer, npm, a modern browser and a [Produck API key](https://agentic.tryproduck.com/quickstart). No desktop plugin, coding agent, session import or separate provider key is required. Live calls use your router account. The test suite runs offline.

```sh
npm ci --ignore-scripts
npm test
```

In PowerShell, read the key without saving it in shell history.

```powershell
$secret = Read-Host "Produck API key" -AsSecureString
$env:PRODUCK_API_KEY = [Net.NetworkCredential]::new("", $secret).Password
try { npm.cmd start } finally { Remove-Item Env:PRODUCK_API_KEY }
```

In Bash, run the following in the same directory.

```bash
read -rs -p 'Produck API key: ' PRODUCK_API_KEY
export PRODUCK_API_KEY
npm start
unset PRODUCK_API_KEY
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The initial Amsterdam → Utrecht example makes a live request. Press Ctrl+C to stop. If PowerShell blocks npm scripts, use `npm.cmd` for all npm commands.

### Optional browser regression test

With Chrome installed, run `npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.66.1`, then `node tests/browser.cjs`. To test the hosted build, run `node build-site.mjs` and `node tests/hosted-browser.cjs`. Both scripts accept a `CHROME_PATH` override for the browser executable. The test uses port 44769 on loopback, intercepts planner requests with the recorded routes, blocks remote tiles, simulates a 503 and checks recovery, local pace changes and keyboard interaction at desktop and phone widths. It needs no key.

## Try it in two minutes

For an opt-in live smoke test, keep the server running and use `npm run test:live` in another terminal. This makes real router calls for two routes and prints the observed best hours at two speeds. No exact weather values are hardcoded.

1. Open **Produck MCP**. A fresh run shows one discovery call, two geocodes, a bike route and a forecast call. The panel distinguishes cache hits and shows elapsed time and attempts. These are app observations, not organizer-certified logs.
2. Compare **Town** with **Route** under the ride metrics. If they differ, inspect the town pick on the actual route. Pick a full date in **Departure window**. Change the average speed. The app ranks that date again, using new arrival times at the same 13 checkpoints. Green is the top hour. Select another bar to compare.
3. Click **Preview ride**. Pause anywhere to see temperature, wind and rain chance. The arrows show wind travel direction. Orange segments indicate a headwind over 5 km/h, green a tailwind over 5 km/h and blue the remainder.
4. Use **Try a route** for Bengaluru → Devanahalli. All times switch to the start location. Set both towns to the same name to test recovery. The last successful ride remains available.
5. **Save ride** stores the endpoints and speed in this browser. Reopen for a new forecast. **Export GPX** downloads the full decoded track, including intermediate geometry.

Rain and gust limits include the chosen value. Daylight requires all 13 sampled hours to be daylight. You can still inspect excluded starts. Limits stay in the current page session. Only the live planner supports arbitrary routes, the street map, animated wind preview and saved rides.

## How Produck powers the workflow

The Node server speaks Streamable HTTP to `https://agentic.tryproduck.com/mcp`. [router.mjs](router.mjs) initializes MCP and sends tool calls. [server.mjs](server.mjs) composes them. The browser never receives the bearer token.

| Stage | Dependency | Output |
| --- | --- | --- |
| `search` | Query three provider catalogs in parallel, filter to the expected GET paths with public or instant access | Runtime route IDs |
| `execute` ×2 | Open-Meteo Geocoding, one lookup per town | Coordinates and country |
| `execute` | GraphHopper with the coordinate pair and bike profile | Polyline, distance and climb |
| `execute` | Open-Meteo hourly weather at 13 equal-distance points along that polyline | Four days of wind, gusts, temperature, daylight and precipitation probability |

Town lookups are cached in memory for 24 hours and paths for six hours. Successful discovery is cached for five minutes. Every submitted route requests weather. A cache hit cannot rescue a cold start during a router outage. Pace, playback and departure comparisons run locally. The server binds to loopback, checks the request origin and accepts only a pair of town names. It never executes arbitrary browser-supplied code. Do not expose this local server to the internet without separate access controls and quota limits.

## How the score works

[ride.mjs](public/ride.mjs) estimates elapsed time from distance and constant speed. It matches each checkpoint to the nearest hourly Unix timestamp, then formats the display in the start point's IANA time zone. The signed wind component is wind speed multiplied by the cosine of the difference between the wind's source bearing and the route heading. Positive means headwind.

The checkpoint penalty adds 0.38 per percentage point of rain probability, 1.35 per km/h of opposing wind, 0.55 per km/h of gust above 24, 1.2 per degree outside 9–26°C and 38 for darkness. The score is 100 minus 80% of the mean penalty and 20% of the highest, floored at zero. The earliest exact tie wins. Hours with missing observations are excluded. The first view favors a date with at least ten remaining choices.

These are transparent design weights, not a safety model. Peak precipitation probability is the largest checkpoint value, not the chance of getting wet over the whole trip. Check warnings, bike access and road conditions independently. Town centers are approximate. Add a country code after a comma to disambiguate. The app caps trips at 300 km and does not model stops, traffic or changes in pace caused by terrain.

## Reliability and privacy

- Missing or rejected credentials fail without retry. Transient network, rate-limit and service errors get up to two retries with increasing delays. No dummy weather is substituted. A missing map tile leaves the track visible.
- Town names and derived coordinates go to Produck and the relevant providers. Browser map requests reveal the displayed area to OpenStreetMap. No location permission or riding history is needed. Clear browser site data to remove saved routes.
- [Observed test runs](docs/observations.json) contain summarized route evidence only. Live forecasts change. Check the in-app panel to verify a new run.

## Credits

[Produck](https://agentic.tryproduck.com/quickstart) · [Open-Meteo forecasts and geocoding](https://open-meteo.com/) · [GeoNames](https://www.geonames.org/) · [GraphHopper](https://www.graphhopper.com/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Map display uses Leaflet and the [standard tile service](https://operations.osmfoundation.org/policies/tiles/). Fonts are Manrope and Space Grotesk via Fontsource. Icons by Lucide. Forecast inputs are adapted from Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party licenses apply to their respective assets and data.
