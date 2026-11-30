# Interactive Traffic

An interactive 3D map of Norwegian public transport. It animates vehicles between stops using Entur’s published GTFS timetable. Positions are estimates based on the schedule.

## Run locally

Install Node.js 22.12 or newer and Python 3.9 or newer, then run:

```sh
npm ci
npm start
```

Open the local address printed by the server. The first load downloads and processes the Ruter timetable. Subsequent requests reuse the local service-day cache in `journeyfetcher/output`. Set `PORT` to choose a different port. To serve a production build, run `npm run build` and then `npm run preview`.

## Map controls

Click the settings gear or the clock to open **Innstillinger**. The corner buttons and mouse pointer hide after three seconds of mouse inactivity. Drag to pan, right-drag to orbit, and scroll to zoom toward the pointer. The controls include playback speed, time of day, transport filters and line styling.

Under **Kartvisning**, adjust **Linjebredde (px)** or toggle **Følg stopphøyder**, enabled by default. Right-drag to tilt the view and adjust **Høydeforstørrelse** to exaggerate relief. The backend samples the Copernicus 90 m surface model at each stop on first use and caches the result. Stops without a sample use the flat-map height. The lines interpolate between stops.

The default view shows mainland Norway at 07:00 with accelerated playback. Append `#now` for the current time or `#ruter` for the Oslo-area timetable. The Oslo background map is hidden by default and can be enabled under **Kartvisning → Bakgrunnskart over Oslo**. Vehicle dots are larger in the national overview and shrink as you zoom into a city. Adjust **Prikkstørrelse** to change their size. The nationwide feed is larger and takes longer to prepare.

## Timetable API

- `/stops` returns stop names and coordinates.
- `/journeys` returns scheduled journeys grouped by departure minute.
- Both accept `agency=ruter` (default), `agency=nsb` (Vy) or `agency=all`. Supply `date=dd-mm-yyyy` for a service date covered by the current feed.
- `/cacheall` prepares all three feeds for today.

Timetable data is provided by Entur and the transport operators under the Norwegian Licence for Open Government Data (NLOD).

Stop elevations produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
