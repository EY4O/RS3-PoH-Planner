# Developing RS3 House Planner

React 19, TypeScript and Vite. The 3D preview uses three.js and loads only when you open it. Tests use Vitest.

## Layout

```
src/App.tsx                 The editor: view state, selection, actions, keyboard, layout
src/App.css                 Design tokens, the 6 themes and all styles (narrow-screen, touch and print rules)
src/components/Canvas.tsx   The 2D plot: camera (zoom, pan, pinch), rooms, pieces, drag, box select, drop
src/components/View3D.tsx   The 3D view (three.js): look at the house, place items and move them. It draws a frame only when something changes
src/components/houseMesh.ts Walls, floors, spiral stairs, beams and roofs for the 3D view, in the 6 house styles
src/components/scenery.ts   Sky, light (day, evening, night), grass, trees and the edge of the plot in 3D
src/components/pieceMesh.ts One furniture piece in 3D: the drawn shape or the local game model
src/components/surfaceMaterial.ts  The 3D material that paints wood grain, stone, metal, cloth and leaves in the shader (no picture files)
src/components/pictureMaterial.ts  The materials for the drawn pictures, for glass and for flames
src/components/topDown.ts   Pictures of furniture from above for the 2D plan, made from the 3D shapes (loads three.js only when it is used)
src/components/furniture3d.ts  The 3D furniture shapes, made from boxes, cylinders, cones and spheres
src/components/modelGeometry.ts  Loads a local game model for the 3D preview (dev server only)
src/components/Catalog.tsx  The build panel on the left: rooms, furniture categories, favourites, storage
src/components/RoomPicker.tsx  The menu of a free doorway: add a room, or change the doorway
src/components/Icon.tsx      The line icons and the coin icon (SVG, drawn for the planner)
src/components/Toolbar.tsx  The row of tools above the plot
src/components/RoomPanel.tsx, PiecePanel.tsx, OverviewPanel.tsx   The details panel on the right
src/components/CostDrawer.tsx                  The cost panel, with the Furniture (what you have built) and Issues tabs
src/components/TopBar.tsx   Plan name, My plans menu, level, limit counters, sync, Share, settings, help
src/components/SettingsPanel.tsx, HelpOverlay.tsx, ContextMenu.tsx
src/components/CommitInput.tsx   Text and number fields that change the plan one time (on Enter or blur)
src/components/useModal.ts       Focus handling for the dialogs
src/components/ErrorBoundary.tsx Recovery screen if a plan cannot be shown
src/data/rooms.ts           Room types, doorway marks, floor styles and level limits (from the wiki's Build mode page)
src/data/houseStyles.ts     The 6 house styles: price, materials and colours
src/data/sizes.ts           Furniture footprint estimates (used only where the game data has no size)
src/data/templates.ts       The 4 house templates, with a planned position for each piece
src/data/wiki.ts            Wiki Bucket API, GE price and picture fetch and parse
src/lib/plan.ts             Plan model, placement rules, shopping list, starter plan, checks for imported plans
src/lib/pieces.ts           Furniture footprints, room tiles, free spots, furniture rules
src/lib/walls.ts            Doorway positions and doorway rules
src/lib/doors.ts            Joins doorways of rooms that meet, and finds where a new room fits at a doorway
src/lib/walk.ts             Rules of the 3D walk: walls stop you, doorways and stairs do not
src/lib/paint.ts            Paints the textures (floors, grass, walls, roofs) on a canvas. There are no image files
src/lib/picture.ts          Saves the 2D plan as a PNG
src/lib/issues.ts           All problems of a plan in one list, and the check for the green or red preview in 3D
src/lib/ops.ts              Pure edit operations (move, turn, duplicate, delete, add)
src/lib/paths.ts            Cobblestone path shapes and their stones (used by the 2D plot and the 3D view)
src/lib/furnitureLook.ts    Which 3D shape and colours a furniture name gets, and how the measured size and colours change them (no three.js, so tests can run it)
src/data/renames.ts         Furniture that got a new name on the wiki: old plans and links get the new name
src/lib/pictures.ts         The planner's own drawings: rugs, paintings, murals, maps, webs, portal swirls (canvas code, no picture files)
src/lib/modelSurface.ts     Smooth normals, dark corners, colours and the surface type of each triangle of a game model
src/lib/modelDetails.ts     Which faces of a game model get a picture or glass, and where its flames are
src/lib/gameModels.ts       The list of local game models and the "Game models" switch (dev server only)
src/lib/library.ts          Saved plans in localStorage, with a merge so two tabs do not overwrite each other
src/lib/share.ts            Compressed share links
src/lib/data.ts             Loading stored data, the browser cache and the live wiki sync
src/lib/camera.ts, csv.ts, favourites.ts, shapes.ts, settings.ts, download.ts, useEvent.ts   Small helpers
src/state/history.ts        Undo and redo (a drag is one step)
src/state/usePlanLibrary.ts The open plan, its history, saving, and the My plans actions
scripts/sync-data.ts        Writes public/data/furniture.json, prices.json and pictures.json from the wiki
scripts/export-sizes.py     Writes public/data/sizes.json from a copy of the game cache
scripts/convert-meshes.py   Writes local-models/ (game models for your PC only) from a mesh export
scripts/export-looks.py     Writes public/data/looks.json (the size and colours of each piece) from local-models/
public/data/                Stored wiki and game data (the fallback when the wiki can't be reached)
```

## Commands

```bash
npm run dev         # dev server
npm test            # unit tests
npm run lint        # oxlint
npm run build       # type check and production build to dist/
npm run preview     # serve dist/
npm run sync-data   # refresh public/data from the wiki
```

## Game models on your PC (optional)

The web site and this repository contain no game models: they belong to Jagex, and the [Jagex Fan Content Policy](https://legal.jagex.com/docs/policies/fan-content-policy) does not permit them in an app. The 3D preview draws its own simple shapes.

For personal use, the dev server can show models that you exported from your own copy of the game. `python scripts/convert-meshes.py` reads a mesh export (a folder with `catalog/*.lua` and `meshes/*.lua`) and writes `local-models/`, which git ignores. `npm run dev` serves that folder, and the 3D toolbar then shows a **Game models** switch (on at first; the browser keeps your choice). A production build does not look for the folder and `npm run build` does not copy it. Do not commit `local-models/`, and do not use pictures of the game models for the README.

## Measured sizes and colours of the 3D shapes

`public/data/looks.json` has numbers only: for each furniture name, the box that the game model fills (`[x0, x1, y0, y1, z0, z1]` in 1/100 tile) and up to 4 colours, each with the percent of the surface that it covers. The 3D preview loads the file when it opens. `applyMeasured` in `src/lib/furnitureLook.ts` moves each colour of a look (body, trim, accent) to the nearest colour of the model, and `fitToBox` in `pieceMesh.ts` scales the drawn shape to the box. The name still selects the shape. A piece with no row keeps the colours and the size that the planner guesses.

To refresh the file: make `local-models/` (see above), then run `python scripts/export-looks.py`.

## Exact furniture sizes

`public/data/sizes.json` maps a furniture name to `[width, depth, kind]` in tiles. The kind is 0 for a normal piece, 1 for a piece that goes on a wall and 2 for a floor cover (rugs, paths, grass); it is left out where the game data is not clear, and the planner then guesses from the name. Those sizes replace the estimates in `src/data/sizes.ts`; a name that is not in the file keeps its estimate. The sizes come from the object definitions in the game cache.

To refresh the file after a game update:

1. Close the game.
2. Copy `js5-16.jcache` from the game's cache folder (for the Steam version: `steamapps/common/RuneScape/RuneScape/`) into `cache/`. Git ignores `cache/`: never commit game files.
3. Run `python scripts/export-sizes.py --report` (Python 3.10 or later, no packages needed).

The script matches object names to wiki furniture names. Wiki names with a variant in brackets, such as `Picket fence (4-tile)`, share one object name in the game, so the script picks the variant by its size. `--report` lists the names that got no exact size. If the script warns that objects could not be read, the game added a new opcode: compare the table in the script with `src/opcodes/locs.jsonc` in [skillbert/rsmv](https://github.com/skillbert/rsmv).

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`: it refreshes the wiki data (and commits it if it changed), runs the tests, builds and deploys to GitHub Pages. It also runs every day for fresh prices.

One-time setup:

1. **Settings → Pages → Source:** GitHub Actions.
2. **Settings → Pages → Custom domain:** `poh.eternalpose.io` (`public/CNAME` has the same name).
3. At the DNS host, add a `CNAME` record: `poh` → `ey4o.github.io`.
