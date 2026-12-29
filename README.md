<h1 align="center">RS3 House Planner</h1>

<p align="center"><b>Plan your RuneScape 3 player-owned house on the real 48×48 plot, and see every plank, bar and coin it costs before you build.</b></p>

<p align="center">
  <a href="https://github.com/EY4O/RS3-PoH-Planner/blob/main/LICENSE"><img src="https://img.shields.io/github/license/EY4O/RS3-PoH-Planner?color=blue" alt="License"></a>
  <a href="https://github.com/EY4O/RS3-PoH-Planner/commits/main"><img src="https://img.shields.io/github/last-commit/EY4O/RS3-PoH-Planner?color=green&logo=github" alt="Last commit"></a>
  <a href="https://poh.eternalpose.io/"><img src="https://img.shields.io/badge/Open-poh.eternalpose.io-e0b351" alt="Open the planner"></a>
  <a href="https://ko-fi.com/looneth"><img src="https://img.shields.io/badge/Ko--fi-Support-FF813F?logo=ko-fi&logoColor=white" alt="Support on Ko-fi"></a>
</p>

RS3 House Planner is a free web app for the player-owned house after the July 2026 rework. Place any of the 12 room shapes on the 48×48 plot over three floors, put furniture where you want it, and get a full shopping list: every material with its Grand Exchange price, room and floor-style coins, plans, the highest Construction level you need and the total gold. It checks your plan against the game's rules and the room and furniture limits for your level. The edge tiles of the plot, where the game doesn't let you build, are marked on the grid. Furniture and prices sync live from the [RuneScape Wiki](https://runescape.wiki/). There's no account and no server: your plans live in your browser. Open it at **[poh.eternalpose.io](https://poh.eternalpose.io/)**.

![The planner: furniture catalog, the plot with a prayer and skilling house, and the room details](docs/images/hero.png)

---

## ✨ Key Features

- 🧱 **Every room shape** — all 12 rooms from the rework with their real doorway marks, level and coin cost. Click or drag a room onto the plot, then move, turn and copy it.
- 🪑 **Furniture with a footprint** — all ~730 furniture pieces from the wiki. Drag, turn and copy each piece; it knows which room it's in.
- 💰 **The full bill** — materials, GE price each, room coins, floor styles, plans, Construction XP and total gold, for the whole house, one floor or one room. Tick off what you already have.
- 📏 **Your level's limits** — rooms, furniture and floors counted against your Construction level, with the level that raises each cap. Rooms and furniture you can't build yet are marked.
- 🚪 **Build from a doorway** — click a red doorway and pick a room, as in the game: only the rooms that fit there are lit, and the new room arrives turned and lined up. The same menu makes the doorway a window or a wall. Rooms that meet open their doorways, stairs make the room above, and the planner warns when furniture blocks a doorway.
- 🗺️ **A plan that looks like your house** — the 2D plan has painted floors and grass, walls in the colour of your house style, and furniture seen from above at its real size.
- 🧊 **Build in 3D** — press **3** for the house in 3D, in any of the 6 house styles. Walls can be up, low, or cut away on the side you look from; roofs are a switch. Place rooms and furniture there too: the preview is green where the game permits the item and red where it does not.
- 🚶 **Walk through it** — go through the rooms and up the stairs at eye height, by day, in the evening or at night with the lamps lit.
- 📷 **Save a picture** — a PNG of the floor plan (with the name, level and cost) or of the 3D view.
- 🧰 **What you already own** — type how many of each piece you have built, and they come off the shopping list. Star the furniture you like to find it again.
- ↶ **Edits you can take back** — undo and redo, multi-select, box select, duplicate, right-click menus and keyboard shortcuts for everything.
- 📂 **Several plans** — keep as many houses as you like, start from one of four templates (a starter home, a prayer and skilling house, a teleport and PvM hub, and an endgame house) laid out around the wiki's house guide, and share a plan with a short link.

## 📸 Screenshots

| | |
|---|---|
| ![The cost panel](docs/images/readme-cost.png) **Cost panel** — every material with its GE price, what you still need to buy, and the total gold | ![The 3D preview](docs/images/readme-3d.png) **3D preview** — walls, doorways, floors, furniture shapes and garden paths, with orbit, pan and zoom |
| ![The doorway menu](docs/images/readme-doorway.png) **Doorways** — click a door mark to add a room, or to make it a doorway, window or wall | ![A new plan](docs/images/readme-start.png) **A fresh start** — one Square and the house portal, as in the game, with four templates to start from |

<sub>Furniture pictures come from the RuneScape Wiki.</sub>

---

## 📦 Installation

### Option 1: **Use it online** (Recommended)

Open **[poh.eternalpose.io](https://poh.eternalpose.io/)**. Nothing to install. It works on desktop, tablet and phone.

### Option 2: **Run it on your computer**

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/EY4O/RS3-PoH-Planner.git
cd RS3-PoH-Planner
npm install
npm run dev
```

Open the address it prints (for example `http://localhost:5173`).

<details>
<summary><b>On Windows, with a double-click</b></summary>

Double-click `Start RS3 House Planner.bat`. The first start installs the packages and gets the latest wiki data, then the planner opens in your browser. Double-click `Create desktop shortcut.bat` once to put a shortcut on your desktop.
</details>

## 🚀 Getting Started

1. Set your **Construction level** in the top bar. The counters next to it show your room, furniture and floor limits.
2. Click a red doorway and pick a room, or pick a room on the left and click the plot. The mouse wheel turns the item in your hand.
3. Select a room and click **+ Add**, or pick a piece on the left and click the plot. **Shift** + click places more than one.
4. Press **C** (or click the bar at the bottom) for the cost panel and the shopping list. Use **Issues** to jump to anything the game wouldn't allow.
5. Press **?** for every shortcut.

---

## 📖 How It Works

<details>
<summary><b>📚 Where the data comes from</b></summary>

- **Furniture and recipes:** the wiki's Bucket API (`furniture` joined with `recipe`): category, level, XP, plans and materials for each piece.
- **GE prices:** the wiki's `Module:GEPrices/data.json`.
- **Rooms, floor styles and limits:** the wiki's [Build mode](https://runescape.wiki/w/Build_mode) page, in `src/data/rooms.ts`. Doorway positions follow the in-game room list.
- The site asks the wiki directly from your browser (prices every 3 hours, furniture once a day) and keeps a copy in your browser. If the wiki can't be reached, it uses the copy in `public/data/`, which a GitHub workflow refreshes every day.
</details>

<details>
<summary><b>📏 Furniture sizes</b></summary>

The wiki doesn't list how many tiles a piece of furniture takes, so the sizes come from the game's own object data (`public/data/sizes.json`), which covers almost every item. The few pieces that couldn't be matched are estimated from the furniture type and name. If a size is wrong, select the piece and change its width and depth: your size is used for every piece with that name.
</details>

<details>
<summary><b>✅ The checks</b></summary>

| Check | Kind |
|---|---|
| Rooms that overlap, are 1 tile apart, or leave the plot | Error |
| Upper floors with no stairs below, or not on top of the right room | Error / warning |
| More rooms, furniture or floors than your level allows | Warning |
| Doorways that don't line up, are closed on one side, or open outside on an upper floor | Error / warning |
| Furniture that overlaps, sticks out of its room, blocks a doorway, or is outdoors upstairs | Error / warning |
| Trees indoors, wall items away from a wall | Error / warning |

Click an issue to go to the rooms or pieces it's about.
</details>

<details>
<summary><b>💾 Where your plans live</b></summary>

- Plans are saved in your browser's `localStorage`, as you edit. Nothing is uploaded.
- **Share** copies a short link with the whole plan packed inside it. Opening a link adds it as a new plan, so it never replaces yours.
- Use **My plans → Export** for a JSON file you can keep or move to another browser, and **Import** to load one.
</details>

<details>
<summary><b>⌨️ Shortcuts</b></summary>

| Key | Does |
|---|---|
| Wheel / pinch | Zoom to the pointer |
| Drag the ground, middle-drag, Space + drag | Move the view |
| Shift-click, Shift + drag | Add to the selection, box select |
| R | Turn the selection, or the item you're placing |
| Arrow keys | Move the selection 1 tile |
| Ctrl + D, E | Duplicate the selection, copy the item under the pointer |
| Delete | Delete the selection |
| Ctrl + Z, Ctrl + Y | Undo, redo |
| Page Up, Page Down | Change floor |
| F, C, 3 | Show the whole house, cost panel, 3D preview |
| ? | Help |
</details>

---

## 🧪 Development

The project layout, tests, data sync and deployment are described in **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**. Run the tests with `npm test`.

## 🤝 Contributing

Issues and pull requests are welcome, especially a wrong furniture size, a room that doesn't match the game, or a rule the planner gets wrong. Include the room or piece name and, if you can, an in-game screenshot.

## 🙏 Credits

- [RuneScape Wiki](https://runescape.wiki/) — furniture, recipes, GE prices and the Build mode rules ([CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/))
- [poh.anthonyarnett.com](https://poh.anthonyarnett.com/) — the original house planner that inspired this one
- [React](https://react.dev), [Vite](https://vite.dev) and [three.js](https://threejs.org) — the app, the build and the 3D preview

## ☕ Support

If the planner saves you a few million gold in wrong planks, you can support its development:

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/looneth)

## 📄 License

[MIT](LICENSE). Wiki data in `public/data/` stays under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/).

This is a free, non-commercial fan project. It isn't made by or connected to Jagex. RuneScape is a trademark of Jagex Ltd.

## 📜 Changelog

<details>
<summary><b>Every version, newest first</b></summary>

- **2.0.0** — A new look in the style of the RS3 build mode: painted 2D floor plans with furniture seen from above, 6 house styles, a rebuilt 3D view with day, evening and night, and a walk mode. Rugs, paintings, portals and murals have their own drawings, and the Christmas furniture has its own shapes. Plans that use renamed furniture (Banquet, Flowerbed trim) still open. New tools: add a room from a doorway, favourites, "I have built" counts, and pictures of the plan as a PNG.
- **1.0.0** — First public version: all 12 rooms, furniture placement with sizes, the full shopping list with live GE prices, level limits, doorway checks, undo and redo, saved plans, templates, share links and the 3D preview.

</details>
