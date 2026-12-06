"""Convert exported furniture meshes to small binary files for the 3D view on this PC only.

The input is the output of a mesh export from your own copy of the game cache (a folder with
`catalog/*.lua` and `meshes/*.lua`). The output goes to `local-models/`, which git ignores.

THE OUTPUT CONTAINS GAME MODEL DATA. It is for personal use on this PC. Do not commit it and
do not put it on a web site (the Jagex Fan Content Policy does not permit that).

How to use:
  python scripts/convert-meshes.py                 (input: plugin/poh-ghost)
  python scripts/convert-meshes.py --input DIR --report

The dev server (`npm run dev`) serves `local-models/`. The 3D view then shows a "Game models"
switch. A production build does not contain the switch and does not read the folder.

File format (little endian), one file for each game object, `<object id>.bin`:
  bytes 0-3    "POHM"
  u32          number of vertices (V)
  u32          number of indices (N, three for each triangle)
  u32          flags: 1 = the indices are 32-bit (else 16-bit), 2 = some vertices are transparent
  i16 * 3V     x, y, z for each vertex. 512 units for each tile, y up, origin at the centre of
               the footprint on the floor.
  u8 * 4V      red, green, blue, alpha for each vertex
  (zero bytes to the next multiple of 4)
  u16 or u32 * N   the vertex numbers of the triangles
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import re
import struct
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ENTRY = re.compile(r'\{ id = (\d+), name = "((?:[^"\\]|\\.)*)", .*?w = (\d+), l = (\d+), kind = (\d+), parts = (\d+), model = (\d+)')
TITLE = re.compile(r"^-- (.*), part \d+\. ")
BLOCK = re.compile(r"\n  (palette|vertices|tris) = \{(.*?)\n  \}", re.S)


def load_matcher():
    """The name matching rules of export-sizes.py (wiki name -> game object name and size)."""
    spec = importlib.util.spec_from_file_location("export_sizes", ROOT / "scripts" / "export-sizes.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules["export_sizes"] = module
    spec.loader.exec_module(module)
    return module


def read_catalog(folder: Path) -> dict[int, dict]:
    """{object id: {w, l, kind, parts, model}} from the catalog files."""
    out: dict[int, dict] = {}
    for path in sorted((folder / "catalog").glob("*.lua")):
        for m in ENTRY.finditer(path.read_text(encoding="utf-8")):
            oid, _label, w, length, kind, parts, model = m.groups()
            out[int(oid)] = {"w": int(w), "l": int(length), "kind": int(kind), "parts": int(parts), "model": int(model)}
    return out


def read_part(path: Path) -> tuple[str, list[int], list[float], list[int]]:
    """(object name, colours, vertex values, triangle indices) of one mesh part."""
    text = path.read_text(encoding="utf-8")
    title = TITLE.match(text)
    blocks = {name: body for name, body in BLOCK.findall(text)}
    palette = [int(v, 16) for v in re.findall(r"0x([0-9A-Fa-f]{8})", blocks["palette"])]
    vertices = [float(v) for v in blocks["vertices"].replace("\n", " ").split(",") if v.strip()]
    tris = [int(v) for v in blocks["tris"].replace("\n", " ").split(",") if v.strip()]
    return (title.group(1) if title else ""), palette, vertices, tris


def read_object(folder: Path, oid: int, parts: int) -> dict:
    """Join the parts of one object into one mesh."""
    name = ""
    pos: list[int] = []
    rgba = bytearray()
    idx: list[int] = []
    for part in range(1, parts + 1):
        name, palette, vertices, tris = read_part(folder / "meshes" / f"{oid}_{part}.lua")
        base = len(pos) // 3
        for i in range(0, len(vertices), 4):
            pos.extend(max(-32768, min(32767, round(v))) for v in vertices[i:i + 3])
            rgba.extend(palette[int(vertices[i + 3]) - 1].to_bytes(4, "big"))
        idx.extend(base + t for t in tris)
    return {"name": name, "pos": pos, "rgba": bytes(rgba), "idx": idx}


def drop_ground_shadows(mesh: dict) -> int:
    """Remove the black shadow planes that some models have on the ground.

    In the game these planes have a soft picture with clear edges. Without that picture they are
    black squares. They are black, near the ground, and almost level.
    """
    pos, rgba, idx = mesh["pos"], mesh["rgba"], mesh["idx"]
    keep: list[int] = []
    for a in range(0, len(idx), 3):
        tri = idx[a:a + 3]
        p = [pos[i * 3:i * 3 + 3] for i in tri]
        if all(rgba[i * 4:i * 4 + 3] == b"\0\0\0" for i in tri) and max(q[1] for q in p) <= 160:
            ux, uy, uz = (p[1][k] - p[0][k] for k in range(3))
            wx, wy, wz = (p[2][k] - p[0][k] for k in range(3))
            nx, ny, nz = uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx
            if abs(ny) > 0.6 * (nx * nx + ny * ny + nz * nz) ** 0.5:
                continue
        keep.extend(tri)
    removed = (len(idx) - len(keep)) // 3
    mesh["idx"] = keep
    return removed


def pack(mesh: dict) -> bytes:
    count = len(mesh["pos"]) // 3
    wide = count > 0xFFFF
    alpha = any(mesh["rgba"][i] < 255 for i in range(3, len(mesh["rgba"]), 4))
    head = b"POHM" + struct.pack("<III", count, len(mesh["idx"]), (1 if wide else 0) | (2 if alpha else 0))
    body = struct.pack(f"<{count * 3}h", *mesh["pos"]) + mesh["rgba"]
    body += b"\0" * (-(len(head) + len(body)) % 4)
    return head + body + struct.pack(f"<{len(mesh['idx'])}{'I' if wide else 'H'}", *mesh["idx"])


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--input", type=Path, default=ROOT / "plugin" / "poh-ghost")
    ap.add_argument("--out", type=Path, default=ROOT / "local-models")
    ap.add_argument("--report", action="store_true", help="print the names with no model")
    args = ap.parse_args()

    catalog = read_catalog(args.input)
    if not catalog:
        print(f"No mesh catalog in {args.input}. Export the meshes first.")
        return 1

    # The object name is in the first line of each mesh file.
    names: dict[int, str] = {}
    for oid in catalog:
        first = args.input / "meshes" / f"{oid}_1.lua"
        if first.exists():
            with first.open(encoding="utf-8") as f:
                m = TITLE.match(f.readline())
            if m:
                names[oid] = m.group(1).strip().lower()

    # Wiki name -> object, with the same rules as the size export.
    matcher = load_matcher()
    groups: dict[str, list[tuple[int, int]]] = defaultdict(list)
    by_key: dict[tuple[str, tuple[int, int]], list[int]] = defaultdict(list)
    for oid, name in sorted(names.items()):
        size = (catalog[oid]["w"], catalog[oid]["l"])
        groups[name].append(size)
        by_key[(name, size)].append(oid)
    furniture = json.loads((ROOT / "public" / "data" / "furniture.json").read_text(encoding="utf-8"))["items"]
    wiki_names = [row[0] for row in furniture]
    sizes, rule, _missing, key_of = matcher.match_all(wiki_names, groups)

    chosen: dict[str, int] = {}
    skipped = Counter()
    for name in wiki_names:
        if name not in sizes or name not in key_of or rule[name] == "same type":
            skipped["no object with this name"] += 1
            continue
        found = by_key.get((key_of[name], sizes[name]), [])
        if not found:
            skipped["no object with this size"] += 1
        elif len({catalog[o]["model"] for o in found}) > 1 and "cobblestone path" in name.lower():
            # The path variants have one name and one size: the drawn stones stay.
            skipped["path variant not known"] += 1
        else:
            chosen[name] = found[0]

    args.out.mkdir(parents=True, exist_ok=True)
    for old in args.out.glob("*.bin"):
        old.unlink()
    total = vertices = shadows = 0
    heights: dict[str, int] = {}
    for oid in sorted(set(chosen.values())):
        mesh = read_object(args.input, oid, catalog[oid]["parts"])
        if drop_ground_shadows(mesh):
            shadows += 1
        data = pack(mesh)
        (args.out / f"{oid}.bin").write_bytes(data)
        total += len(data)
        vertices += len(mesh["pos"]) // 3
        heights[str(oid)] = max(mesh["pos"][1::3], default=0)
    index = {
        "note": "Game model data for personal use on this PC. Do not publish.",
        "unit": 512,
        "models": chosen,
        "heights": heights,
    }
    (args.out / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    (args.out / "README.txt").write_text(
        "This folder contains game model data that belongs to Jagex Ltd.\n"
        "It is for personal use on this PC. Do not commit it and do not put it on a web site.\n",
        encoding="utf-8",
    )

    print(f"Objects in the export: {len(catalog)}. Furniture names: {len(wiki_names)}.")
    print(f"Furniture with a model: {len(chosen)} ({len(set(chosen.values()))} files, {total / 1e6:.1f} MB, {vertices:,} vertices).")
    print(f"Models with a ground shadow plane removed: {shadows}.")
    for reason, n in skipped.most_common():
        print(f"  {n:4}  {reason}")
    if args.report:
        for name in wiki_names:
            if name not in chosen:
                print("   ", name)
    print(f"Wrote {args.out.relative_to(ROOT)}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
