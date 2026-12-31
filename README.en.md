# Starship Flight 16 simulator

[中文](README.md)

A 3D simulator that replays the whole of SpaceX Starship Flight 16 in the browser: liftoff, booster return, satellite deployment, a day in orbit, re-entry, and the ship being caught by the tower. Rotate and zoom freely, in Chinese or English.

**Open it: https://yoyeung.github.io/StarShipSimulator/**

![Booster 23 above the launch mount in the English version](docs/booster-catch-en.jpg)

| Booster return | Re-entry |
|---|---|
| ![Booster boostback burn](docs/boostback.jpg) | ![Ship 43 in plasma](docs/reentry.jpg) |
| **Liftoff** | **Ship catch** |
| ![Liftoff at T+6 s](docs/liftoff.jpg) | ![Ship 43 between the tower arms](docs/ship-catch.jpg) |

> Speed, altitude, Mach number and propellant on screen come from a physics model, not from the webcast. Only the event times are official. See [Accuracy](#accuracy).

## Controls

| Action | Mouse or touch | Keyboard |
|---|---|---|
| Rotate | Drag | |
| Zoom | Scroll, pinch, double-click to move closer | `+` `-` |
| Play or pause | Pause button | Space |
| Previous or next event | Back, Next | `←` `→` |
| Auto, ship, booster, tower, Earth camera | Buttons at bottom right | `1` to `5` |
| Switch language | 中文 or EN at top right | |

Auto pace runs in real time at key moments and speeds up through the long coasts. You can also pick a fixed speed from 0.25× to 1000×.

The page opens in English by default. URL options: `?lang=zh` opens in Chinese, and `?q=0` lowers the quality for slower devices.

## Run it locally

There is nothing to install or build. Browsers do not load modules from a file opened directly, so start a local server:

```bash
git clone https://github.com/yoyeung/StarShipSimulator.git
```

```bash
cd StarShipSimulator && python3 -m http.server 8000
```

Then open http://localhost:8000/.

## How it was made

### 1. Collecting the data

Every event time from liftoff to the catches was taken from SpaceX's own page. Wikipedia, MaxQ, Spaceflight Now, Space.com and NASASpaceflight were used to cross-check them and to add the orbit, inclination, launch azimuth, return path and engine status. What each source was used for is listed in [`js/data.js`](js/data.js) and under "Data & sources" on the page.

### 2. Computing the trajectory

SpaceX has not released second-by-second telemetry to download, so everything between the events had to be computed. The Python code in [`tools/trajectory/`](tools/trajectory) integrates V3 thrust, propellant, gravity, Earth's rotation and air drag. Least squares then adjusts the unknown parameters until the result passes through the official times and the published orbit.

| File | What it computes |
|---|---|
| `solve2.py` | Ascent, hot staging, booster return and landing |
| `entry3.py` | Orbit insertion, deorbit, re-entry |
| `build.py` | Attitude, the final landing segment, sampled output |
| `fix_heading.py` | Nose heading during the final fall |

An early version had the ship turn 180 degrees by itself at T+22:31. The nose followed the ground track, but the horizontal speed there is only about 12 m/s, so its direction was unstable. `fix_heading.py` now eases the nose to the heading where the landing flip begins.

Rebuilding [`data/trajectory.json`](data/trajectory.json) takes less than a minute:

```bash
pip install -r tools/trajectory/requirements.txt
```

```bash
sh tools/trajectory/run.sh
```

### 3. Building the 3D scene

The scene is drawn in the browser with [three.js](https://threejs.org/) and GLSL shaders on WebGL 2.

- **Rocket and tower**: [`js/models.js`](js/models.js) builds them in code from published dimensions. No ready-made 3D model files are used.
- **Earth and atmosphere**: [`js/earth.js`](js/earth.js) ray-traces every pixel for scattering, day and night, clouds and glint on the sea.
- **Flames, smoke and plasma**: [`js/effects.js`](js/effects.js) follows air pressure, thrust and speed. Exhaust plumes spread out at high altitude, for example.
- **Range of scale**: the scene runs from a few metres to thousands of kilometres, so coordinates are relative to the camera and the depth buffer is logarithmic.

### 4. Fixing the flashing and black screen

Early versions flashed whenever there was fire, and sometimes half the screen went black. The shaders called `pow()` on negative numbers. Some graphics cards return NaN for that, and the bloom effect then spread one bad pixel over the whole frame. After the fix, a check was written that swaps in a strict `pow()` in a headless browser and counts bad pixels at many moments of the flight:

```bash
node tools/check-render.js
```

The check needs Playwright and Chromium.

### 5. Hull materials

The hull detail in [`js/materials.js`](js/materials.js) is computed live instead of read from an image, so it stays sharp when you zoom in. It covers the steel rings and welds, stringers, hexagonal heat-shield tiles, frost from the cold propellant, engine soot and heat discolouration. Frost, soot and scorch marks change with mission time.

### 6. Ground and Earth textures

The area around Starbase uses NAIP aerial photography at 0.6 m per pixel. Those photos are from 2022 and the launch site has grown since, so that part was redrawn from the Sentinel-2 satellite image taken on launch day. The wider region uses Sentinel-2 directly, and the globe uses NASA Blue Marble. The layers were colour-matched to hide the seams.

### 7. Two languages and testing

All text exists in Chinese and English, and the browser remembers your choice. After each change the checks covered bad pixels over the whole flight, flicker during playback, leftover Chinese in the English version, and the layout from 360-pixel phones to desktop.

The project was conceived, tested and directed by [@yoyeung](https://github.com/yoyeung). The code was written by [Claude Code](https://claude.com/claude-code).

## Accuracy

| Item | Published | This model |
|---|---|---|
| Max Q | T+0:58 | T+0:59.5 |
| Orbit | 264 × 275 km | 264 × 275 km |
| Inclination | 30.5° | 30.50° |
| Height at ship landing burn | Under 1 km | 0.83 km |
| Subsonic | T+22:29:47 | Mach 0.77 at that time |

The orbit and inclination were targets used to tune the model, so their match is expected and is not independent proof.

Guesses and differences:

- The engine count in the boostback burn (33, then 13) follows earlier V3 flights. No official figure for Flight 16 was found.
- The ship catch uses SpaceX's T+22:32:09. Wikipedia lists T+22:31:22.
- Satellites are assumed to leave about 105 seconds apart.
- The return path is worked out from public descriptions. No data was found for where the nose pointed on the way back and during the final fall.
- Tile layout, welds, frost and scorch marks follow the usual look of these vehicles. They are not copied from photos of Ship 43 or Booster 23.
- The tower and ground equipment are simplified.

## Files

```
index.html            page, styles, text in both languages
js/                   scene, models, materials, Earth, effects, interface, mission data
data/trajectory.json  the computed trajectory
tex/                  ground and Earth textures
vendor/               three.js r170
tools/trajectory/     Python code that computes the trajectory
tools/check-render.js bad-pixel check
docs/                 README images
```

## Credits

### Mission data

- [SpaceX: Starship Flight 16](https://www.spacex.com/launches/starship-flight-16/Starship): official event times
- [SpaceX: Starship vehicle page](https://www.spacex.com/vehicles/starship): propellant capacity, engine counts
- [Wikipedia: Starship flight 16](https://en.wikipedia.org/wiki/Starship_flight_16): orbit, liftoff time
- [MaxQ: Starlink Group 31-3](https://www.maxq.app/launches/starship-starlink-group-31-3-starship-flight-16): launch azimuth, orbit measurements
- [Spaceflight Now](https://spaceflightnow.com/2026/12/22/double-catch-historic-milestone-for-spacexs-revolutionary-starship-launcher/): how both catches went
- [Space.com: mission timeline](https://www.space.com/space-exploration/launches-spacecraft/spacex-starship-flight-16-launch-double-landing-test-what-time-full-timeline)
- [Space.com: what is new in V3](https://www.space.com/space-exploration/launches-spacecraft/the-worlds-biggest-rocket-how-spacexs-new-starship-v3-differs-from-its-predecessors)
- [NASASpaceflight: Flight 15 review](https://www.nasaspaceflight.com/2026/11/starship-flight-15-spacex-history/): return path

### Imagery

- **NAIP 2022 aerial photography**: US Department of Agriculture, public domain, via the [Texas Geographic Information Office](https://data.geographic.texas.gov/); cropped, recoloured and partly redrawn
- **Sentinel-2**: contains modified Copernicus Sentinel data 2026, via the [Registry of Open Data on AWS](https://registry.opendata.aws/sentinel-2-l2a-cogs/)
- **Earth by day**: [NASA Visible Earth, Blue Marble](https://visibleearth.nasa.gov/images/57730/), using files from [threejs-earth](https://github.com/franky-adl/threejs-earth) and [three-globe](https://github.com/vasturiano/three-globe); recoloured and merged
- **Clouds and night lights**: [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); resized and merged

### Software and fonts

- [three.js](https://threejs.org/) r170, MIT, [licence text](vendor/three-LICENSE.txt)
- [NumPy](https://numpy.org/), [SciPy](https://scipy.org/) and [Numba](https://numba.pydata.org/) for the trajectory
- [Barlow](https://fonts.google.com/specimen/Barlow) and [Noto Sans HK](https://fonts.google.com/noto/specimen/Noto+Sans+HK), SIL Open Font License, loaded from Google Fonts

## Disclaimer

Fan-made. Not affiliated with or endorsed by SpaceX. SpaceX, Starship and Starlink are trademarks of SpaceX.
