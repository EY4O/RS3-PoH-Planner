"""Measure the furniture models and write public/data/looks.json for the drawn 3D shapes.

The file has numbers only: for each furniture name, the box that the model fills and its
main colours. The planner uses them to give its own drawn shapes the right size and colours.
It contains no model data.

Input: `local-models/` (see scripts/convert-meshes.py) and public/data/sizes.json.

How to use:
  python scripts/export-looks.py

Each row is [x0, x1, y0, y1, z0, z1, colour, share, colour, share, ...]:
  - the box, in 1/100 of a tile, in the frame of the drawn shape: x is the width, y is up,
    z is the depth, the centre of the footprint is 0, and the back of the piece is at -z.
    For a wall piece the wall is at z = -50 for a piece that is one tile deep.
  - up to 4 colours (RGB numbers), each with the part of the surface that it covers, in percent.
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UNIT = 512
#: The exported colours include a baked light (0.58 to 1.0). This is the mean value.
MEAN_LIGHT = 0.8
#: A wall in the 3D view is thicker than in the game: wall pieces are moved out of it.
WALL_OFFSET = 0.09
MAX_COLOURS = 4


def read_model(path: Path):
    d = path.read_bytes()
    count, n, flags = struct.unpack_from("<III", d, 4)
    pos = struct.unpack_from(f"<{count * 3}h", d, 16)
    rgba = d[16 + count * 6:16 + count * 10]
    start = (16 + count * 10 + 3) & ~3
    idx = struct.unpack_from(f"<{n}{'I' if flags & 1 else 'H'}", d, start)
    return pos, rgba, idx


def extent(values: list[int]) -> tuple[int, int]:
    """Lowest and highest value, without the outer 1 percent on each side (loose small parts)."""
    values = sorted(values)
    cut = len(values) // 100
    return values[cut], values[len(values) - 1 - cut]


def feature(rgb: tuple[float, float, float]) -> tuple[float, float, float, float]:
    """A colour as hue and saturation (not changed by light) plus a weak brightness value."""
    top = max(rgb) or 1.0
    return (rgb[0] / top, rgb[1] / top, rgb[2] / top, 0.6 * top / 255)


def distance(a, b) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


def palette(pos, rgba, idx) -> list[tuple[int, int]]:
    """The main colours of a model: [(RGB number, percent of the surface)], largest first."""
    bins: dict[int, list[float]] = {}
    for a in range(0, len(idx), 3):
        i, j, k = idx[a:a + 3]
        if rgba[i * 4 + 3] < 128:
            continue
        p, q, r = pos[i * 3:i * 3 + 3], pos[j * 3:j * 3 + 3], pos[k * 3:k * 3 + 3]
        ux, uy, uz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
        wx, wy, wz = r[0] - p[0], r[1] - p[1], r[2] - p[2]
        area = ((uy * wz - uz * wy) ** 2 + (uz * wx - ux * wz) ** 2 + (ux * wy - uy * wx) ** 2) ** 0.5
        if not area:
            continue
        rgb = [(rgba[i * 4 + c] + rgba[j * 4 + c] + rgba[k * 4 + c]) / 3 for c in range(3)]
        key = (int(rgb[0]) >> 4 << 8) | (int(rgb[1]) >> 4 << 4) | (int(rgb[2]) >> 4)
        b = bins.setdefault(key, [0.0, 0.0, 0.0, 0.0])
        b[0] += area
        for c in range(3):
            b[c + 1] += rgb[c] * area
    if not bins:
        return []
    points = [(b[0], (b[1] / b[0], b[2] / b[0], b[3] / b[0])) for b in bins.values()]
    points.sort(key=lambda p: -p[0])
    total = sum(p[0] for p in points)
    feats = [feature(p[1]) for p in points]

    # k-means with a fixed start: the largest colour, then the colour that is farthest from the centres.
    centres = [feats[0]]
    while len(centres) < min(MAX_COLOURS, len(points)):
        far = max(range(len(points)), key=lambda n: min(distance(feats[n], c) for c in centres) * points[n][0] ** 0.25)
        if min(distance(feats[far], c) for c in centres) < 0.12:
            break
        centres.append(feats[far])
    groups: list[list[int]] = []
    for _ in range(12):
        groups = [[] for _ in centres]
        for n, f in enumerate(feats):
            groups[min(range(len(centres)), key=lambda c: distance(f, centres[c]))].append(n)
        for c, members in enumerate(groups):
            weight = sum(points[n][0] for n in members)
            if weight:
                centres[c] = tuple(sum(feats[n][k] * points[n][0] for n in members) / weight for k in range(4))
    out = []
    for members in groups:
        weight = sum(points[n][0] for n in members)
        if weight / total < 0.02:
            continue
        rgb = [min(255, round(sum(points[n][1][c] * points[n][0] for n in members) / weight / MEAN_LIGHT)) for c in range(3)]
        out.append(((rgb[0] << 16) | (rgb[1] << 8) | rgb[2], round(100 * weight / total)))
    out.sort(key=lambda c: -c[1])
    return out


def main() -> int:
    folder = ROOT / "local-models"
    if not (folder / "index.json").exists():
        print("No local-models folder. Run scripts/convert-meshes.py first.")
        return 1
    index = json.loads((folder / "index.json").read_text(encoding="utf-8"))["models"]
    sizes = json.loads((ROOT / "public" / "data" / "sizes.json").read_text(encoding="utf-8"))["sizes"]

    measured: dict[int, tuple] = {}
    looks: dict[str, list[int]] = {}
    for name in sorted(index):
        oid = index[name]
        if oid not in measured:
            pos, rgba, idx = read_model(folder / f"{oid}.bin")
            used = sorted(set(idx))
            if not used:
                measured[oid] = ()
                continue
            box = [extent([pos[i * 3 + axis] for i in used]) for axis in range(3)]
            measured[oid] = (box, palette(pos, rgba, idx))
        if not measured[oid]:
            continue
        (x0, x1), (y0, y1), (z0, z1) = measured[oid][0]
        size = sizes.get(name, [])
        if len(size) > 2 and size[2] == 1:
            # A wall piece hangs on the west side of its tile in the game. In the drawn frame the
            # wall is at the back (-z) and the piece goes along x.
            row = [z0 / UNIT, z1 / UNIT, y0 / UNIT, y1 / UNIT, x0 / UNIT + WALL_OFFSET, x1 / UNIT + WALL_OFFSET]
        else:
            # The game has north as +z. The drawn frame has the back (north) at -z.
            row = [x0 / UNIT, x1 / UNIT, y0 / UNIT, y1 / UNIT, -z1 / UNIT, -z0 / UNIT]
        row = [round(v * 100) for v in row]
        for colour, share in measured[oid][1]:
            row += [colour, share]
        looks[name] = row

    out = {
        "source": "Measured from the furniture models of the game: [x0, x1, y0, y1, z0, z1, colour, percent, ...]. "
                  "The box is in 1/100 tile, in the frame of the drawn shape. No model data.",
        "count": len(looks),
        "looks": looks,
    }
    target = ROOT / "public" / "data" / "looks.json"
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Furniture with measurements: {len(looks)}. Wrote {target.relative_to(ROOT)} ({target.stat().st_size // 1024} KB).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
