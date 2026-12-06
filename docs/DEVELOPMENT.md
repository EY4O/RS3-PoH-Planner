# Developing RS3 House Planner

React 19, TypeScript and Vite. The 3D preview uses three.js and loads only when you open it. Tests use Vitest.

## Layout

```
src/App.tsx                 The editor: state, undo history, actions, keyboard, layout
src/App.css                 Design tokens and all styles (dark theme, narrow-screen and print rules)
src/components/Canvas.tsx   The 2D plot: camera (zoom, pan, pinch), rooms, pieces, drag, box select, drop
src/components/View3D.tsx   The 3D preview (three.js)
src/components/Catalog.tsx  Rooms and Furniture tabs on the left
src/components/RoomPanel.tsx, PiecePanel.tsx   The details panel on the right
src/components/CostDrawer.tsx                  The cost panel and the Issues tab
src/components/TopBar.tsx   Plan name, My plans menu, level, limit counters, sync, Share, help
src/components/ContextMenu.tsx, HelpOverlay.tsx
src/data/rooms.ts           Room types, doorway marks, floor styles and level limits (from the wiki's Build mode page)
src/data/sizes.ts           Furniture footprint estimates
src/data/templates.ts       Starter templates
src/data/wiki.ts            Wiki Bucket API and GE price fetch and parse
src/lib/plan.ts             Plan model, placement rules, shopping list, starter plan
src/lib/pieces.ts           Furniture footprints, room tiles, free spots, furniture rules
src/lib/walls.ts            Doorway positions and doorway rules
src/lib/ops.ts              Pure edit operations (move, turn, duplicate, delete, add)
src/lib/library.ts          Saved plans in localStorage
src/lib/share.ts            Compressed share links
src/lib/data.ts             Loading stored data, the browser cache and the live wiki sync
src/state/history.ts        Undo and redo (a drag is one step)
scripts/sync-data.ts        Writes public/data/furniture.json and prices.json from the wiki
public/data/                Stored wiki data (the fallback when the wiki can't be reached)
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

## Exact furniture sizes

`public/data/sizes.json` maps a furniture name to `[width, depth]` in tiles. Those sizes replace the estimates in `src/data/sizes.ts`; a name that is not in the file keeps its estimate. The sizes come from the object definitions in the game cache.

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
