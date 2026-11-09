# Floor Plan Studio

Turn a screenshot of an apartment floor plan into a 3D model you can decorate.

## Use it

Open `floorplan/index.html` through a web server (for example GitHub Pages at
`https://<user>.github.io/I-love-you/floorplan/`, or run `python3 -m http.server` in
this folder and visit http://localhost:8000). Opening the file directly from disk
will not work because browsers block ES modules on `file://`.

1. **Import floor plan**: choose, paste (Ctrl/Cmd + V) or drop a screenshot.
2. **Set scale**: drag along a wall you know the length of and type it (`12' 6"`).
3. **Trace rooms**: Auto-trace (click inside each room) or draw the corners.
4. **Doors / windows / openings**: click a wall to place, then drag along it.
5. **Style**: click anything to change floors (wood, herringbone, carpet, tile,
   checkerboard, marble, concrete), wall paint, accent walls, baseboards, ceilings,
   doors, door frames, window frames, curtains and lighting. Add and arrange furniture.
6. **See it**: pick a room above the 3D view to stand in its doorway, in a corner,
   or look from above. Drag to look around. "Save picture" downloads the view.

### Lighting and realism

The 3D view renders with soft contact shadows (ambient occlusion), sunlight that
comes in through your windows and moves with the **Time** slider, a sky outside,
and a gentle glow on light bulbs. Each room has a ceiling light (flush mount,
pendant, chandelier, recessed cans, ceiling fan or none) with on/off, brightness,
bulb color and finish. Add floor lamps (drum, arc, tripod, uplight), table lamps,
pendants and wall sconces; every lamp really lights the room. **Render quality**
can be switched to Fast on slower phones.

### Furniture options

Sofas: standard, L sectional or sofa with chaise (left/right), length presets from
5' to 10', track/rolled/slope/no arms, pillow/tight/tufted back, linen, velvet,
bouclé or leather, wood/metal/skirted legs and throw pillows. TVs: 32" to 85" on a
stand or wall mounted at any height, screen on or off. Beds in twin to cal king with
five headboards. Dining tables with 0 to 8 chairs, rugs in six patterns and common
sizes, coffee table shapes and tops, islands with bar stools and more.

### Multiple designs

Every layout is its own saved design and autosaves as you work (stored in your
browser with IndexedDB). Open several at once as tabs across the top, and use
**My designs** to search, sort (last edited, newest, oldest, name, size, rooms),
open several in tabs, duplicate, rename, export or delete, one at a time or in
bulk. **Save a copy** makes a variation (for example a bold paint scheme) without
touching the original. Use **Export** / **Open** to keep file backups or move
designs to another device.

## Shortcuts

V select, S set scale, A auto-trace, P draw room, B rectangle, D door, W window,
O opening, Esc cancel, Enter finish room, Delete remove, R rotate furniture 90°,
arrows nudge, Ctrl/Cmd + D duplicate, Ctrl/Cmd + Z undo, Shift + Ctrl/Cmd + Z redo.

Three.js (MIT) is vendored in `vendor/`.
