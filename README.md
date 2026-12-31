# Slipstream

**Which hour should I leave by bike?** Slipstream compares departure times using the forecast where the rider will be, when they get there. Change your pace and the same roads can have a different best hour.

![Slipstream cycling planner showing wind along the Amsterdam to Utrecht route](docs/ride.png)

## Verify without a key

Download [the offline replay](docs/replay.html) and open the file locally in a browser. It works without a server, installation or network. Expand a date and speed to inspect every scored start and the top ride's 13 checkpoints. This is a historical comparison, separate from the live planner.

With Node 22+, run `node docs/compare.mjs` to check the demo numbers and `node docs/replay.mjs --check` to recompute the entire page from the saved inputs. Omit `--check` to regenerate it. Neither command needs npm packages. See the [submission write-up](docs/submission.md).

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

## Try it in two minutes

[Download the 112-second captioned demo](docs/Slipstream-demo.mp4) or [read the transcript](docs/Slipstream.srt). The recording shows the earlier live build. Warning text, keyboard navigation, mobile labels and town matching have since been refined. For an opt-in live smoke test, keep the server running and use `npm run test:live` in another terminal. This makes real router calls for two routes and prints the observed best hours at two speeds. No exact weather values are hardcoded.

1. Open **Produck MCP**. A fresh run shows one discovery call, two geocodes, a bike route and a forecast call. The panel distinguishes cache hits and shows elapsed time and attempts. These are app observations, not organizer-certified logs.
2. Pick a full date in **Departure window**. Change the average speed. The app ranks that date again, using new arrival times at the same 13 checkpoints. Green is the top hour. Select another bar to compare.
3. Click **Preview ride**. Pause anywhere to see temperature, wind and rain chance. The arrows show wind travel direction. Orange segments indicate a headwind over 5 km/h, green a tailwind over 5 km/h and blue the remainder.
4. Use **Try a route** for Bengaluru → Devanahalli. All times switch to the start location. Set both towns to the same name to test recovery. The last successful ride remains available.
5. **Save ride** stores the endpoints and speed in this browser. Reopen for a new forecast. **Export GPX** downloads the full decoded track, including intermediate geometry.

## Why use the whole ride?

![Amsterdam to Utrecht comparison at 22 km/h](docs/comparison.png)

Run `node docs/compare.mjs` offline. It imports the app’s scoring functions and checks a [saved forecast](docs/forecast-sample.json) retrieved on 30 December 2026 at 17:04 UTC. This is one selected example. The app always requests fresh weather.

Compare all 24 hourly starts on 1 January 2027 in Amsterdam local time on the same 43.2 km path. Assume 22 km/h, no stops and the nearest hourly forecast. The earliest tie wins.

| How to choose | Start → finish | Points matched to dark hours | Peak rain chance |
| --- | --- | --- | --- |
| Lowest penalty at the first point at departure | 16:00 → 17:58 | 9 of 13 | 89% |
| Slipstream using all 13 points at estimated arrival | 14:00 → 15:58 | 0 of 13 | 88% |

Both rows describe the full route after choosing a start. The first method uses just the initial heading and Amsterdam weather at departure. The second uses each local heading and forecast. The main difference is daylight. Neither option looks dry. At 12 km/h the first method still picks 16:00 and Slipstream shifts to noon.

**Does location alone explain the earlier departure?** No. Keeping the same headings and arrival times but reusing Amsterdam’s hourly series everywhere also yields 14:00 at 22 km/h. That model gives a peak rain chance of 73% compared with 88% along the route. These figures describe forecasts. We have no observed riding outcomes.

Across all four dates and both speeds, the two time-aware methods agree on 5 of 8 top hours, including all four comparisons with 24 starts. The three differences occur on partial days (30 December at 12 km/h and 2 January at both speeds). These are overlapping forecasts for one route. They cannot establish accuracy or superiority.

The sample retains trip distance, checkpoint coordinates, retrieval time, zones and hourly inputs. Forecast data from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Checkpoints sampled from a GraphHopper route based on [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

### Fresh forecast check

On 31 December at 05:06–05:07 UTC we ran both routes in the browser again. Each run showed one search and four successful execute calls on the first attempt. Changing speed triggered no additional planner requests.

| January 1 start in the departure town | 22 km/h | 12 km/h |
| --- | --- | --- |
| Amsterdam → Utrecht | 10:00 | 09:00 |
| Bengaluru → Devanahalli | 07:00 | 07:00 |

The recommendation can change as forecasts update. The video, offline replay and linked observations retain the December 30 examples. This later check is a separate app observation.

## How Produck powers the workflow

The Node server speaks Streamable HTTP to `https://agentic.tryproduck.com/mcp`. [router.mjs](router.mjs) initializes MCP and sends tool calls. [server.mjs](server.mjs) composes them. The browser never receives the bearer token.

| Stage | Dependency | Output |
| --- | --- | --- |
| `search` | Query three provider catalogs in parallel, filter to the expected GET paths with public or instant access | Runtime route IDs |
| `execute` ×2 | Open-Meteo Geocoding, one lookup per town | Coordinates and country |
| `execute` | GraphHopper with the coordinate pair and bike profile | Polyline, distance and climb |
| `execute` | Open-Meteo hourly weather at 13 equal-distance points along that polyline | Four days of wind, gusts, temperature, daylight and precipitation probability |

Town lookups are cached in memory for 24 hours and paths for six hours. Every submitted route rediscovers the services and requests weather. Pace, playback and departure comparisons run locally. The server binds to loopback, checks the request origin and accepts only a pair of town names. It never executes arbitrary browser-supplied code. Do not expose this local server to the internet without separate access controls and quota limits.

## How the score works

[ride.mjs](public/ride.mjs) estimates elapsed time from distance and constant speed. It matches each checkpoint to the nearest hourly Unix timestamp, then formats the display in the start point's IANA time zone. The signed wind component is wind speed multiplied by the cosine of the difference between the wind's source bearing and the route heading. Positive means headwind.

The checkpoint penalty adds 0.38 per percentage point of rain probability, 1.35 per km/h of opposing wind, 0.55 per km/h of gust above 24, 1.2 per degree outside 9–26°C and 38 for darkness. The score is 100 minus 80% of the mean penalty and 20% of the highest, floored at zero. The earliest exact tie wins. Hours with missing observations are excluded. The first view favors a date with at least ten remaining choices.

These are transparent design weights, not a safety model. Peak precipitation probability is the largest checkpoint value, not the chance of getting wet over the whole trip. Check warnings, bike access and road conditions independently. Town centers are approximate. Add a country code after a comma to disambiguate. The app caps trips at 300 km and does not model stops, traffic or changes in pace caused by terrain.

## Reliability and privacy

- Missing or rejected credentials fail without retry. Transient network, rate-limit and service errors get up to two retries with increasing delays. No dummy weather is substituted. A missing map tile leaves the track visible.
- Town names and derived coordinates go to Produck and the relevant providers. Browser map requests reveal the displayed area to OpenStreetMap. No location permission or riding history is needed. Clear browser site data to remove saved routes.
- [Observed test runs](docs/observations.json) contain summarized route evidence only. Live forecasts change. Check the in-app panel to verify a new run.

## Credits

[Produck](https://agentic.tryproduck.com/quickstart) · [Open-Meteo forecasts and geocoding](https://open-meteo.com/) · [GeoNames](https://www.geonames.org/) · [GraphHopper](https://www.graphhopper.com/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Map display uses Leaflet and the [standard tile service](https://operations.osmfoundation.org/policies/tiles/). Fonts are Manrope and Space Grotesk via Fontsource. Icons by Lucide. Third-party licenses apply to their respective assets and data.
