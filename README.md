# UAV line of sight

A web app that checks whether a ground station keeps its radio link to a UAV along a planned route.
It installs on a phone and works without internet once an area is saved.

Open it: https://kamilsyahid89-hash.github.io/los-planner/

## What it shows

- Where the link is clear, tight or lost along the route, and why
- When each link loss starts and how long it lasts
- The lowest height for a clear link, and the lowest safe height for a straight flight home
- A coverage map around the station
- A one-page site report, saved as PowerPoint, PDF or PNG

## Install

- **Android:** open the address in Chrome, then menu > Install app.
- **iPhone:** open the address in Safari, then Share > Add to Home Screen.

## Use it without internet

1. On Wi-Fi, open the installed app and set up your route.
2. Go to **Offline** and tap **Save area**.
3. Turn on airplane mode and check that the route and map still open.

## Your data

Plans, settings and saved areas stay on your device. They are not sent to this repository.
The map services see which area you load, and the place search sees what you type.
Do not add plans, reports or positions to this repository, because it is public.

## Before you rely on it

- The starting values, including the radio frequency and range, are estimates. Enter the figures from your UAV manual in **Setup**.
- Terrain comes from satellite data and can be wrong by several metres. Tree heights are estimates.
- Times do not include wind, climbs or turns.
- Compare the results with a real flight first. This is a planning aid, not a flight safety system.

## Publish a change

1. Raise the number in `los-app-7` at the top of `sw.js` by one. Without this, installed apps do not update.
2. Select **Add file > Upload files**, drop in the changed files and select **Commit changes**.
3. Wait a few minutes. People then see an **Update app** button.

## Take the site offline

Go to **Settings > Pages**, open the menu beside the live address and select **Unpublish site**.
Copies already installed on phones keep working until they are deleted.

## Run it on a computer

There is nothing to build. In this folder, run `python3 -m http.server 8792`, then open http://localhost:8792.

## Data and libraries

- Terrain: Mapterhorn, using Copernicus GLO-30
- Tree heights: Meta and World Resources Institute
- Map: OpenFreeMap, OpenMapTiles and OpenStreetMap contributors
- Libraries: MapLibre GL JS, geotiff.js, proj4js and PptxGenJS
