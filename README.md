# RS3 House Planner

Plan your RuneScape 3 player-owned house (after the July 2026 rework): place rooms on the 48×48 plot over three floors, add furniture to each room, and get a full shopping list with Grand Exchange prices and the total gold.

## Features

- Full-screen editor: catalog on the left, plot in the middle, details on the right, cost panel at the bottom.
- All 12 room shapes with their doorway marks. Place by click or drag and drop, move, turn, duplicate, delete. Stairs (×2 cost) and floor styles.
- Furniture pieces with a size on the plot: place, drag, turn, copy. Change the size of a piece if the estimate is wrong.
- Zoom to the pointer (wheel or pinch), pan (drag the ground, middle-drag or Space-drag), Fit.
- Undo and redo (a drag is one step). Multi-select (Shift-click, Shift-drag box), right-click menus, keyboard shortcuts (press ?).
- Doorways: right-click a door mark to make it a window or a wall. Checks for doorways that do not line up, furniture that blocks a doorway and open doorways on upper floors.
- Limits for your Construction level in the top bar (rooms, furniture, floors). Locked rooms and furniture are marked.
- Cost panel: total gold, room coins, floor styles, GE materials, plans, highest level, XP. Cost for the whole house, one floor or one room. “I have” column. Copy, CSV and print.
- Issues tab: click an issue to go to it.
- Several saved plans, starter templates, short share links (a shared plan opens as a new plan), export and import.
- 3D preview (three.js): walls with door gaps and windows, floors, stairs and furniture boxes.

## Data

All data comes from the [RuneScape Wiki](https://runescape.wiki/) (CC BY-NC-SA 3.0):

- Furniture: the wiki Bucket API (`furniture` joined with `recipe`).
- GE prices: `Module:GEPrices/data.json`.
- Rooms, floor styles and limits: the [Build mode](https://runescape.wiki/w/Build_mode) page (in `src/data/rooms.ts`).

The site syncs live from the wiki in the browser (prices every 3 hours, furniture every day). If the wiki cannot be reached, it uses the stored copy in `public/data/`. Run `npm run sync-data` to update the stored copy. The GitHub workflow does this each day.

## Run locally

On Windows: double-click `Start RS3 House Planner.bat`. The first start installs the packages and gets the wiki data, then the planner opens in your browser. Double-click `Create desktop shortcut.bat` one time to put a shortcut on your desktop.

By hand:

You need Node.js 20 or newer.

```sh
npm install
npm run sync-data   # get all furniture and prices (the repository has sample data only until the first sync)
npm run dev         # open the address it shows, for example http://localhost:5173
```

Other commands: `npm test`, `npm run build`, `npm run preview`.

## Deploy

`.github/workflows/deploy.yml` builds and deploys to GitHub Pages. In the repository settings, set Pages → Source to "GitHub Actions" and set the custom domain.

Not made by or connected to Jagex. RuneScape is a trademark of Jagex Ltd.
