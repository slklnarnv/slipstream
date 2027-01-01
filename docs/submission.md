# Slipstream · Can I leave at noon?

**[Open the live planner](https://slipstream-quackathon.vercel.app/)** — no account or download required. Start with the recorded example or enter two towns and select **Plan route** for a fresh forecast.

I need to cycle from Amsterdam to Utrecht by 14:00. Noon works on paper. But the forecast near the finish breaks my rain limit. If I ride slower, even 11:00 fails.

Slipstream works backward from a deadline. It checks every hourly departure at each whole speed in my range, matching arrival times to weather along the route. I can inspect the exact checkpoint that rules out a start. When nothing fits, I can see how far the forecast misses my limits.

Produck MCP search discovers three services. Four execute calls turn two towns into coordinates, a GraphHopper cycling route and one Open-Meteo forecast covering 13 points on that route. Changing pace or limits runs locally. Credentials stay server-side. Retries are bounded, and failed requests preserve the previous ride.

## Judge walkthrough (about 60 seconds)

Start on the [live planner](https://slipstream-quackathon.vercel.app/) or [download the standalone replay](https://github.com/slklnarnv/slipstream/releases/download/v1.2.0/replay.html). In the hosted planner select **Start walkthrough** to restore the recorded Amsterdam → Utrecht example for January 1, 2027, with the December 31 05:35 UTC recording and open **Arrive by** at 14:00. The standalone replay also has this recording; select it and open **Arrive by** manually if needed.

| Change | Latest qualifying hourly start |
| --- | --- |
| 22 km/h, with default limits | 12:00 |
| Maximum peak rain 80% | 11:00 |
| Allow slower pace of 16 km/h | 10:00 |
| Maximum gust 40 km/h | No match |

Inspect the rejected start to see the forecast checkpoint responsible. Then enter Bengaluru, IN → Devanahalli, IN and select **Plan route** to try arbitrary live input with the local time zone. Open **Produck MCP** to see the actual request stages and outcomes. The Amsterdam recording is the reproducible weather demonstration; Bengaluru validates route coverage, not a rain-driven decision.

The planner is an experimental weather-fit tool, not a safety guarantee. Estimates use constant speed and hourly forecast samples; no observed outcomes or accuracy advantage are established.

## Evidence and reproducibility

- [Live validation](validation.json): one discovery request and four executions succeeded on the first attempt in the December 31 recorded run.
- [Comparisons across recordings](matrix.md): origin-only and route-aware forecasts can agree or disagree; the results include tradeoffs rather than claiming that the route model always wins.
- Run `npm ci --ignore-scripts` and `npm test` with Node 22+. The offline suite passed all 28 tests, plus the replay/report consistency checks. The hosted app starts with replay data without consuming live API calls until requested. The guided walkthrough and return from live results were tested at desktop, 390 px and 320 px phone widths using recorded fixtures, without consuming credits.

**[Final polished 103-second demo](https://github.com/slklnarnv/slipstream/releases/download/v1.2.0/Slipstream-Final-Launch-Cut.mp4)** · [Download the original 103-second demo](https://github.com/slklnarnv/slipstream/releases/download/v1.2.0/Slipstream-demo.mp4) · [Live run at 01:12](validation.json) · [Earlier calls](routes.json) · [Setup and limitations](../README.md)