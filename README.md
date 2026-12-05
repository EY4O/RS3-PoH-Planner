# RS3 House Planner

Plan your RuneScape 3 player-owned house (after the July 2026 rework): place rooms on the 48×48 plot over three floors, add furniture to each room, and get a full shopping list with Grand Exchange prices and the total gold.

## Features

- Room grid with all 12 room shapes, rotation, drag to move, stairs (×2 cost) and floor styles.
- Ground, first and second floor, with the floor rules from the wiki.
- Warnings for overlap, rooms closer than 2 tiles, rooms outside the plot, missing stairs, and room, furniture and floor limits for your Construction level.
- Searchable list of all furniture from the RuneScape Wiki, with level, materials and cost.
- Shopping list: materials, GE price each, totals, room coins, floor style coins, total gold, highest level needed, Construction XP, plans needed, and items with no GE price. Download as CSV.
- Plans save in the browser. Share link, export and import.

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
