# Floor Plan Studio

Design your new home before you move in. Turn a floor plan screenshot into a 3D
home, try paint, floors, lighting and furniture in true sizes, see every room in
realistic light, and print a shopping list. Free, no account, and everything stays
on the person's own device.

## What people can do

- **Start any way they like:** upload a screenshot or photo of a floor plan (or paste
  or drop it), pick a starter layout (studio, 1, 2 or 3 bedroom), open the furnished
  sample, or draw a blank plan.
- **Bring a plan to life:** set the scale with one known wall, auto-trace rooms by
  clicking inside them, place doors, windows and openings.
- **Style everything:** one-click whole-home styles (Scandinavian, Modern Farmhouse,
  Mid-Century, Japandi, Coastal, Industrial, Classic, Bold), then fine tune floors
  (wood, herringbone, carpet, tile, checkerboard, marble, concrete), wall paint and
  accent walls, trim, doors and frames, windows and curtains, ceiling fixtures and lamps.
- **Furnish in real sizes:** 30+ pieces with common size presets, drag handles on
  the plan, and options such as sofa type and length, TV size and bed size.
- **See it in 3D:** stand in each doorway or corner, look around, change the time of
  day to watch sunlight move through the windows, switch lights on and off, save
  pictures.
- **Shop it:** a shopping list with paint by color (gallons or liters, two coats,
  openings subtracted), flooring with waste allowance, baseboard, doors, windows and
  furniture by room. Print it, save it as PDF or download a spreadsheet.
- **Keep and share:** every design autosaves; many designs, tabs, search and sort;
  share links that open as a copy; export and import design files.
- Built for a desktop or laptop: resizable plan and 3D panes, collapsible side panel,
  full screen 3D, right-click menus, click anything in 3D to edit it, furniture that
  snaps flush to walls, a measuring tape, copy and paste between designs, and
  pictures up to 4K. Feet and inches or metric. Installable as a desktop app and
  works offline after the first visit.

## Publish it

It is a static site with no build step and no server code. Publish the contents of
this `floorplan/` folder on any static host:

- **GitHub Pages:** Settings, Pages, deploy from the branch. The app is then at
  `https://<user>.github.io/<repo>/floorplan/`. For a cleaner address, put the
  contents of this folder in its own repository.
- **Netlify, Vercel or Cloudflare Pages:** set the publish directory to `floorplan`
  (no build command), or drag the folder onto Netlify's deploy page.

It must be served over HTTPS (or `localhost`) for saving, offline mode and install
to work. Opening `index.html` straight from disk does not work because browsers
block ES modules on `file://`. To try it locally: `python3 -m http.server` inside
this folder, then visit http://localhost:8000.

When you change files, bump `CACHE` in `sw.js` so returning visitors get the update.

## Privacy

There is no backend. Designs are stored in the visitor's browser (IndexedDB) and
are never uploaded. Share links carry the design inside the link itself (the floor
plan screenshot is left out).

## Files

- `index.html`: page, styles and import map
- `js/app.js`: app shell, panels, designs and tabs, welcome, sharing
- `js/editor2d.js`: 2D plan editor; `js/autotrace.js`: room detection from screenshots
- `js/scene3d.js`: 3D renderer, lighting and camera views
- `js/furniture.js`, `js/materials.js`, `js/textures.js`: furniture, materials, floors
- `js/templates.js`, `js/themes.js`, `js/report.js`: starter layouts, styles, shopping list
- `js/store.js`: saved designs; `js/geom.js`: geometry and units
- `vendor/`: Three.js r160 (MIT license, see `vendor/THREE_LICENSE`)

## Shortcuts

V select, S set scale, A auto-trace, P draw room, B rectangle, D door, W window,
O opening, M measure, F full screen 3D, `\` hides the side panel, Esc cancel, Enter finish room, Delete remove, R rotate furniture 90°,
arrows nudge, Ctrl/Cmd + C / X / V copy, cut and paste, Ctrl/Cmd + D duplicate, Alt + drag places without snapping, Ctrl/Cmd + Z undo, Shift + Ctrl/Cmd + Z redo,
? help.
