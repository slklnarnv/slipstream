# Slipstream · When should I leave by bike?

A cyclist with a flexible start can compare departure hours, change pace, inspect conditions along a bike route and export the track to GPX. Slipstream estimates arrival at 13 checkpoints and matches each to the nearest hourly forecast. It ranks starts by rain probability, opposing wind, gusts, temperature and daylight.

Produck MCP search discovers three API routes. Two execute calls resolve towns through Open-Meteo Geocoding. GraphHopper uses those coordinates to find a cycling route. That geometry determines the locations for a single Open-Meteo forecast request. Changing pace recalculates the ride locally. The activity panel distinguishes cache hits and retries. Incomplete hours are excluded, and a failed lookup keeps the previous ride visible.

In the [December 30 offline replay](replay.html), the January 1 Amsterdam–Utrecht pick moves from 14:00 at 22 km/h to noon at 12 km/h. Amsterdam weather projected through time picks the same hours, but at 22 km/h the route shows a peak rain chance of 88% versus 73% in town. Across the eight date and speed comparisons, town and route agree on five top hours, including every full-day case. These are forecast estimates. Check local warnings and road access before riding.

[112-second demo](Slipstream-demo.mp4) · [Recorded live runs](observations.json) · [Setup, scoring and attribution](../README.md)
