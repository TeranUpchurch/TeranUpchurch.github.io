# Teran Upchurch · Portfolio

A single page drawn in 46,200 glowing dots (three.js), one for every line of checker-verified Lean in the accepted proofs (five that reuse other contributors' files are left out). The dots form the mark: a black hole
with an accretion disk that turns by Kepler's law and Doppler beaming on the side moving toward
the viewer, at the centre of a turning Milky Way of about 150,000 more dots (galaxy.js), with the
Sun, its inner planets, nearby stars and nebulae marked and labeled. As visitors scroll, the dots re-form into an atom for the SLAC
internship, a glucose molecule for the Campus Nutrition Planner, airflow around a spinning ball
(the Magnus effect) for Baseball Trends, a trefoil knot for the Lean proofs, and Voyager 1 flying past Saturn, for contact, with seven of its moons, some small bodies from that part of the solar system and a distant Earth. Saturn is drawn as big as it looked from the ship at its closest, 124,000 km above the clouds. The rings and the planet's flattening are to scale. The moons keep their real order, relative sizes and speeds, but their orbits are drawn closer in (Titan's would be far off the screen) and the moons twice as big next to the planet.
The cursor is a small light that the shapes turn toward.

Shapes can be played with. The dots under the pointer glow, and a click sends a small shockwave through them (a
bright front and a very slight shake). Drag to turn a shape, and click for something true about each one: each ring of the atom grows as its
electron absorbs light and jumps, and the nucleus comes apart and is pulled back together; energy spreads along the bonds of the glucose; the push on the baseball is dragged by the tip of its arrow, seen from behind the plate, with its spin and break worked
out live and named after the closest big-league pitch; a light runs one lap of the knot and
paints it in three colors that all meet at every crossing, the classic proof that it cannot be untied (a second click takes them off); in the Voyager scene, a click sends a
radio message to Earth, spins one of the small bodies, or lays a line of light across the rings that winds up as the inner ones get ahead. Each project has a slight tint of its own.

Each section is reached in its own way (`travel` in the dots' vertex shader): everything spirals into the black hole and
comes out as an atom; loose atoms join into glucose; a gust carries the dots off and the ball flies in; the dots are wound
into one thread that ties itself into the knot; the dots rush past like stars and the Voyager scene grows out of the distance;
the scene falls as code.

The pitch names use 2026 average movement for eight pitch types from Baseball Savant's pitch movement leaderboard, weighted
by pitches thrown (`PITCHES` in `main.js`), and compare movement only, not speed.

The baseball's numbers: lift coefficient 0.336 · (1 − e^(−6.041 S)), where S is the spin factor r·ω/v ([Alan Nathan's fit
to Hawk-Eye data](https://baseball.physics.illinois.edu/HawkeyeSpinAnalysis-Part%20I-rev1.pdf)), for a 94 mph pitch over
its last 50 feet with all of its spin useful. A 2,300 rpm fastball comes out at 19 inches of ride; the league average,
where some spin is wasted, is 16.

"Explore the galaxy" turns any way round (a quaternion, no stops). Leave with the button, Esc, the browser's back
button, the logo, or by zooming all the way out and carrying on. On the front page the disk is turned so that the Sun
sits near the middle, clear of the text, at any screen shape (`placeSun` in `galaxy.js`).

## Going back

The site as it was before the scroll-driven motion is tagged `v1-before-journey`. To restore it without losing any history:

```powershell
git restore --source v1-before-journey --staged --worktree .
```

Then commit and push.

## Built for recruiters

- The first screen shows name, role, school, availability, and links to all three projects. Nothing waits on the intro.
- Each project reads as Problem / Built / Result, followed by numbers, with technical depth under "How it's built".
- **Plain view** (top bar) turns off WebGL and shows a plain document; it's remembered per device and used
  automatically when a browser has no WebGL.
- Browsers: tested in Chrome, Firefox and WebKit (Safari's engine). The import map must stay above every `modulepreload`, or Firefox can't load three.js.
- Loading: `prepare()` in `main.js` asks the graphics card for the shaders before the shapes are built, so the two overlap. Firefox prepares shaders one at a time and would otherwise freeze on the first frame, so keep `dotsVertex` cheap to compile.
- Phones: `phoneView()` in `journey.js` gives the shape's height and how much of it shows, from the scroll position alone. It drifts down while hidden behind text, makes one slow rise between sections, and fades as a whole when text reaches it. The change from one shape to the next starts at a line and plays to its end by itself (0.85 s).
- Keyboard: a skip link, focus outlines, and native buttons and `<details>`. Space, Page Up/Down, Home, End and the arrow keys glide like the wheel does and never stop between two sections; Tab flows to each link.
- Reduced motion: if the device asks for less motion (Windows: Animation effects off), the page holds still and `.motion-ask` offers "Play animations". The choice is saved as `motion` in localStorage; the script after the stylesheet link in `index.html` then makes `prefers-reduced-motion` read as off. Visitors without that setting never see it.
- `og.jpg` is the link preview card for LinkedIn, Slack and iMessage.
- Real screenshots of both live apps sit beside their write-ups.
- Plain view never downloads three.js. Slow devices drop to 1× resolution, then 60% of the dots.
- Printing (or Save as PDF) gives a clean light one-pager with every detail section open.

## Files

- `index.html`: page text and the loader
- `styles.css`: layout and type (moss-black and sage)
- `main.js`: renderer, shaders, loader, morphing, light, glint and shine
- `shapes.js`: generates every shape in the browser (no 3D model is downloaded), and where each dot goes in its trick
- `journey.js`: turns the scroll position into "between these two shapes, this far along", so the dots stream from one to the next and back
- `glide.js`: smooth wheel and keyboard scrolling that settles on sections, and stays on them when the window is resized
- `play.js`: numbers that count up, titles that settle, and evidence that answers when pointed at
- `mark.svg`: the logo and favicon; `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` and `site.webmanifest` for home screens
- `og.jpg`: 1200×630 link preview image
- `img/`: real screenshots of the live apps
- `404.html`, `robots.txt`, `sitemap.xml`
- `_tools/` (not published): regenerates `og.jpg` and the icons from the mark's geometry

## Before publishing

The résumé links (top bar, Contact section and the SLAC case study) open `resume.pdf` in this folder.
To update it, replace that file with the new PDF.

## Preview locally

ES modules need a web server, so opening the file directly won't work:

```powershell
python -m http.server 8765 --directory D:\portfolio
```

Then open http://127.0.0.1:8765/ in Chrome or Edge.

## Publish free on GitHub Pages

Create a public repository named `TeranUpchurch.github.io`, push this folder to `main`,
and the site goes live at https://teranupchurch.github.io/.

## Keeping it current

The numbers are written into `index.html`: 49 proofs and 46,200 lines of Lean (Dec 30; the credited files total 72,234 lines, but the five Erdős 114 ones, 26,034 lines, are adapted from other contributors' proofs and are not counted), best rank #144 (from Teran, Dec 30; the leaderboard was offline, so it could not be checked; the share uses the 6,959 contributors counted on Dec 23, 2.07%, and that count only grows), 800+ SLAC devices, 25 universities and the Baseball Trends results. Those are for the models on the live site, each year predicted from earlier years only. Trades: `research/deadline.py` over 2022-26 found 93 of 449 traded players in its yearly top 100 lists (17, 20, 18, 18, 20), against 33.9 for random picks and 36 for the player-only version. Signings: the Combined model had the new club in its top 5 for 24.78% of 460 players who changed teams, against 17.24% at random (`docs/research-baseline.md`). Pitchers: `research/transform.py` replayed over 2023-26 for pitchers who changed teams: fastball speed missed by 0.688 mph on 161 forecasts (0.727 for reusing last year's), strikeout minus walk rate by 3.84 points on 188 (4.46), and 685 of 816 results in 2026 fell inside 80% ranges set from earlier years. Across all 26 measures it beats last year's number on only 15, so don't claim more than the page does. Playoff odds were checked too and only match picking the best July records. The fastball chart comes from `_tools/make-velo.py`. Don't quote the 16.5% first-pick rate on all 552 signings: always guessing the old team scores 16.7%. All as of 2026-12-21.
Update them there.

## Case study and logo options

- `slac.html` (with `case.css`) is the SLAC Network Monitor case study. The tool's code is internal to SLAC, so the page uses an architecture diagram and an illustrated viewer with invented device names.
- Orbiting dots use part codes 6.x (6 + orbit radius / 4); the shader turns them about the shape's `fx` axis. The other logo candidates were never published; their code is kept locally in `_tools/mark-candidates.js` (git-ignored).
- Stat numbers link to their sources (CI, merged PRs, write-ups, the Left to Solve profile).

On the intro, **Explore the galaxy** (or clicking the black hole) opens a full-screen view: drag to turn, scroll or pinch to zoom, and pick a landmark to fly to it. Esc or the back button returns to the page.

The scorecard counts only players who changed teams. Across all 552 signings the model's first pick is right 16.5% of the time, but always guessing the old team scores 16.7%. All as of 2026-12-21. so that figure is not a result to quote.
