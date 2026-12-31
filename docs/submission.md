# Slipstream · Can I leave at noon?

**[Open the live planner](https://slipstream-quackathon.vercel.app/)** — no account or download required. Start with the recorded example or enter two towns and select **Plan route** for a fresh forecast.

I need to cycle from Amsterdam to Utrecht by 14:00. Noon works on paper. But the forecast near the finish breaks my rain limit. If I ride slower, even 11:00 fails.

Slipstream works backward from a deadline. It checks every hourly departure at each whole speed in my range, matching arrival times to weather along the route. I can inspect the exact checkpoint that rules out a start. When nothing fits, I can see how far the forecast misses my limits.

Produck MCP search discovers three services. Four execute calls turn two towns into coordinates, a GraphHopper cycling route and one Open-Meteo forecast covering 13 points on that route. Changing pace or limits runs locally. Credentials stay server-side. Retries are bounded, and failed requests preserve the previous ride.

In the [recorded example](replay.html), open **Arrive by**, set peak rain to 80%, then set the slower pace to 16 km/h. The latest start moves from noon to 11:00 to 10:00. A gust ceiling of 40 km/h leaves no match. These are forecasts and rider preferences, not observed outcomes or safety advice.

[103-second demo](Slipstream-demo.mp4) · [Live run at 01:12](validation.json) · [Earlier calls](routes.json) · [Setup and limitations](../README.md)