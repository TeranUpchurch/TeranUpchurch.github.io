# Teran Upchurch · Portfolio

A single page drawn in 39,605 glowing dots (three.js), one for every line of checker-verified Lean in the 15 accepted proofs. The dots form the mark: a black hole
with an accretion disk that turns by Kepler's law and Doppler beaming on the side moving toward
the viewer, at the centre of a turning Milky Way of about 150,000 more dots (galaxy.js), with the
Sun, its inner planets, nearby stars and nebulae marked and labeled. As visitors scroll, the dots re-form into an atom for the SLAC
internship, a glucose molecule for the Campus Nutrition Planner, airflow around a spinning ball
(the Magnus effect) for Baseball Trends, a trefoil knot for the Lean proofs, and two orbiting neutron stars sending gravitational waves across a sheet of spacetime for contact.
The cursor is a small light that the shapes turn toward.

## Built for recruiters

- The first screen shows name, role, school, availability, and links to all three projects. Nothing waits on the intro.
- Each project reads as Problem / Built / Result, followed by numbers, with technical depth under "How it's built".
- **Plain view** (top bar) turns off WebGL and shows a plain document; it's remembered per device and used
  automatically when a browser has no WebGL.
- Keyboard: a skip link, focus outlines, and native buttons and `<details>`.
- `og.jpg` is the link preview card for LinkedIn, Slack and iMessage.
- Real screenshots of both live apps sit beside their write-ups.
- Plain view never downloads three.js. Slow devices drop to 1× resolution, then 60% of the dots.
- Printing (or Save as PDF) gives a clean light one-pager with every detail section open.

## Files

- `index.html`: page text and the loader
- `styles.css`: layout and type (moss-black and sage)
- `main.js`: renderer, shaders, loader, morphing, light, glint and shine
- `shapes.js`: generates every shape in the browser (no 3D model is downloaded)
- `mark.svg`: the logo and favicon; `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` and `site.webmanifest` for home screens
- `og.jpg`: 1200×630 link preview image
- `img/`: real screenshots of the live apps
- `404.html`, `robots.txt`, `sitemap.xml`
- `_tools/` (not published): regenerates `og.jpg` and the icons from the mark's geometry

## Before publishing

The résumé button is a placeholder ("Résumé · coming soon"). Put `resume.pdf` in this folder,
then replace both résumé placeholders (top bar and Contact section) with the links in the comments above them.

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

The numbers are written into `index.html`: 15 proofs (39,605 lines of Lean), rank #249 of 6,800, 800+ SLAC devices, 27 universities, 7,500 players and the Baseball Trends scorecard (16.5% vs 3.3% chance on 552 signings, from docs/research-baseline.md), as of 2026-12-17.
Update them there.

## Case study and logo options

- `slac.html` (with `case.css`) is the SLAC Network Monitor case study. The tool's code is internal to SLAC, so the page uses an architecture diagram and an illustrated viewer with invented device names.
- Orbiting dots use part codes 6.x (6 + orbit radius / 4); the shader turns them about the shape's `fx` axis. The other logo candidates were never published; their code is kept locally in `_tools/mark-candidates.js` (git-ignored).
- Stat numbers link to their sources (CI, merged PRs, write-ups, the Left to Solve profile).

On the intro, **Explore the galaxy** (or clicking the black hole) opens a full-screen view: drag to turn, scroll or pinch to zoom, and pick a landmark to fly to it. Esc or the back button returns to the page.
