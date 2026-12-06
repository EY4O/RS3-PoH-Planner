"""Write public/data/sizes.json: exact furniture footprints from the game cache.

The RuneScape Wiki does not give furniture sizes. The sizes are in the object ("loc")
definitions of the game cache. This script reads a COPY of the cache file, matches the
object names to the furniture names in public/data/furniture.json, and writes the sizes.

How to use:
  1. Close the game.
  2. Copy js5-16.jcache from the game's cache folder into cache/ in this project.
     (cache/ is in .gitignore. Never commit game files.)
  3. python scripts/export-sizes.py

Options:
  --cache PATH   the copied cache file (default: cache/js5-16.jcache)
  --report       print each furniture name that got no exact size

Opcode table: github.com/skillbert/rsmv, src/opcodes/locs.jsonc.
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
import struct
import sys
import zlib
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------- cache reader


def unpack(data: bytes) -> bytes:
    if data[:3] != b"ZLB":
        raise ValueError("Unknown cache container: " + data[:8].hex())
    return zlib.decompress(data[8:])


class Buf:
    def __init__(self, data: bytes):
        self.d = data
        self.p = 0

    def u8(self) -> int:
        v = self.d[self.p]
        self.p += 1
        return v

    def u16(self) -> int:
        v = struct.unpack_from(">H", self.d, self.p)[0]
        self.p += 2
        return v

    def u24(self) -> int:
        v = int.from_bytes(self.d[self.p:self.p + 3], "big")
        self.p += 3
        return v

    def u32(self) -> int:
        v = struct.unpack_from(">I", self.d, self.p)[0]
        self.p += 4
        return v

    def skip(self, n: int) -> None:
        self.p += n
        if self.p > len(self.d):
            raise IndexError("read past the end")

    def smart(self) -> int:
        """Variable unsigned short: 1 or 2 bytes."""
        return self.u8() if self.d[self.p] < 128 else self.u16() - 32768

    def bigsmart(self) -> int:
        """Variable unsigned int: 2 or 4 bytes."""
        return self.u16() if self.d[self.p] < 128 else self.u32() & 0x7FFFFFFF

    def string(self) -> str:
        end = self.d.index(b"\0", self.p)
        s = self.d[self.p:end].decode("cp1252", "replace")
        self.p = end + 1
        return s

    def eof(self) -> bool:
        return self.p >= len(self.d)


def read_index(data: bytes) -> dict[int, list[int]]:
    """JS5 reference table -> {archive id: [file ids]}."""
    b = Buf(data)
    proto = b.u8()
    if proto >= 6:
        b.u32()
    flags = b.u8()
    rd = b.bigsmart if proto >= 7 else b.u16
    n = rd()
    ids, last = [], 0
    for _ in range(n):
        last += rd()
        ids.append(last)
    if flags & 1:
        b.skip(4 * n)  # names
    b.skip(4 * n)  # crc
    if flags & 8:
        b.skip(4 * n)
    if flags & 2:
        b.skip(64 * n)  # whirlpool
    if flags & 4:
        b.skip(8 * n)  # sizes
    b.skip(4 * n)  # versions
    counts = [rd() for _ in range(n)]
    out = {}
    for aid, c in zip(ids, counts):
        files, last = [], 0
        for _ in range(c):
            last += rd()
            files.append(last)
        out[aid] = files
    return out


def split_archive(data: bytes, files: list[int]) -> dict[int, bytes]:
    if len(files) == 1:
        return {files[0]: data}
    b = Buf(data)
    b.u8()
    start = b.u32()
    out = {}
    for f in files:
        end = b.u32()
        out[f] = data[start:end]
        start = end
    return out


FLAGS = {0x11, 0x12, 0x15, 0x16, 0x17, 0x1B, 0x36, 0x37, 0x38, 0x39, 0x3E, 0x40, 0x49, 0x4A,
         0x52, 0x58, 0x59, 0x5A, 0x5B, 0x5E, 0x60, 0x61, 0x62, 0x67, 0x69, 0x6C, 0x6D, 0x6E, 0x6F,
         0xA8, 0xA9, 0xB1, 0xBC, 0xBD, 0xC6, 0xC7, 0xC8, 0xCB}
U8 = {0x13, 0x1C, 0x1D, 0x27, 0x45, 0x4B, 0x51, 0x65, 0x68, 0x71, 0xB2, 0xBA, 0xC4, 0xC5, 0xCA}
U16 = {0x2C, 0x2D, 0x3C, 0x41, 0x42, 0x43, 0x44, 0x46, 0x47, 0x48, 0x5F, 0x66, 0x6B,
       0xA4, 0xA5, 0xA6, 0xA7, 0xBE, 0xBF, 0xC0, 0xC1, 0xC2, 0xC3}


def skip_model_morphs(b: Buf, varbit_bytes: int) -> None:
    b.u16()
    b.skip(varbit_bytes)
    b.u16()
    flags = b.u8()
    if flags & 1:
        for _ in range(b.u8()):
            b.u8()
            for _ in range(b.u8()):
                b.skip(4)
                b.bigsmart()
                b.skip(min(b.u8(), 3))
    if flags & 2:
        for _ in range(b.u8()):
            b.u8()
            for _ in range(b.u8()):
                b.skip(4)
                b.bigsmart()
    for bit in (4, 8, 16):
        if flags & bit:
            for _ in range(b.u8()):
                b.u8()
                b.skip(8 * b.u8())
    b.u16()


def parse_loc(data: bytes) -> dict | None:
    """Return the fields we use, or None if the definition cannot be read."""
    b = Buf(data)
    r = {"name": None, "w": 1, "h": 1, "actions": [], "params": {}, "types": set()}
    try:
        while not b.eof():
            op = b.u8()
            if op == 0:
                break
            if op in (1, 5):
                for _ in range(b.u8()):
                    r["types"].add(b.u8())
                    for _ in range(b.u8()):
                        b.bigsmart()
                if op == 5:
                    for _ in range(b.u8()):
                        b.bigsmart()
                        b.bigsmart()
            elif op == 2:
                r["name"] = b.string()
            elif op == 3:
                b.string()
            elif op == 0x0E:
                r["w"] = b.u8()
            elif op == 0x0F:
                r["h"] = b.u8()
            elif op in FLAGS:
                pass
            elif op in U8:
                b.u8()
            elif op in U16:
                b.u16()
            elif op == 0x18:
                b.bigsmart()
            elif 0x1E <= op <= 0x22 or 0x96 <= op <= 0x9A:
                r["actions"].append(b.string())
            elif op in (0x28, 0x29):
                b.skip(4 * b.u8())
            elif op == 0x2A:
                b.skip(b.u8())
            elif op in (0x4D, 0x5C, 0xCF, 0xD0):
                b.skip(3 if op >= 0xCF else 2)
                b.u16()
                if op in (0x5C, 0xD0):
                    b.bigsmart()
                for _ in range(b.smart() + 1):
                    b.bigsmart()
            elif op == 0x4E:
                b.skip(3)
            elif op == 0x4F:
                b.skip(5)
                b.skip(2 * b.smart())
            elif op == 0x5D:
                b.skip(2)
            elif op in (0x63, 0x64):
                b.skip(3)
            elif op == 0x6A:
                for _ in range(b.u8()):
                    b.bigsmart()
                    b.u8()
            elif op == 0xA0:
                b.skip(2 * b.smart())
            elif op in (0xA2, 0xA3, 0xAD):
                b.skip(4)
            elif op in (0xAA, 0xAB):
                b.smart()
            elif op == 0xC9:
                for _ in range(6):
                    b.smart()
            elif op == 0xCC:
                b.skip(27 * b.u8())
            elif op == 0xCD:
                skip_model_morphs(b, 2)
            elif op == 0xD1:
                skip_model_morphs(b, 3)
            elif op == 0xCE:
                b.skip(b.u16())
            elif op == 0xF9:
                for _ in range(b.u8()):
                    is_str = b.u8()
                    key = b.u24()
                    r["params"][key] = b.string() if is_str else b.u32()
            else:
                return None  # An opcode that is not in the table: the game format changed.
    except (IndexError, ValueError, struct.error):
        return None
    return r


#: Object parameter that all house furniture has (the furniture record id).
HOUSE_PARAM = 4550


#: Placement kind of a piece, from the model types of its object.
NORMAL, WALL, FLOOR = 0, 1, 2


def placement(types: set[int]) -> int:
    """22 = floor decoration (rugs, paths, grass); 4 to 8 = wall decoration (paintings, cobwebs)."""
    if types and types <= {22}:
        return FLOOR
    if types and types <= {4, 5, 6, 7, 8}:
        return WALL
    return NORMAL


#: {lower-case name: {(w, h): {placement kinds}}}, filled by read_house_locs.
KINDS: dict[str, dict[tuple[int, int], set[int]]] = defaultdict(lambda: defaultdict(set))


def read_house_locs(cache: Path) -> tuple[dict[str, list[tuple[int, int]]], int, int]:
    """Return ({lower-case name: [(w, h), ...]}, objects read, objects not readable)."""
    db = sqlite3.connect(f"file:{cache.as_posix()}?mode=ro", uri=True)
    index = read_index(unpack(db.execute("select DATA from cache_index where KEY=1").fetchone()[0]))
    groups: dict[str, list[tuple[int, int]]] = defaultdict(list)
    total = failed = 0
    for key, data in db.execute("select KEY, DATA from cache order by KEY"):
        for raw in split_archive(unpack(data), index[key]).values():
            total += 1
            loc = parse_loc(raw)
            if loc is None:
                failed += 1
            elif loc["name"] and (HOUSE_PARAM in loc["params"] or "Move" in loc["actions"]):
                key = loc["name"].strip().lower()
                groups[key].append((loc["w"], loc["h"]))
                KINDS[key][(loc["w"], loc["h"])].add(placement(loc["types"]))
    db.close()
    return groups, total, failed


# ---------------------------------------------------------------- name matching

#: Wiki base name -> game object name, where the two are different.
ALIASES = {
    "banquet": "banquet table",
    "toad totem": "toadtem",
    "stone trim": "flowerbed trim",
    "wood trim": "flowerbed trim",
}
#: These wiki names are the 1-tile pieces of a set that also has long pieces.
ONE_TILE_BASES = {"stone trim", "wood trim"}

TILE = re.compile(r"(\d+)-tile")

#: Cobblestone paths: the game has 7 objects with one name (five 2x2, one 1x2, one 4x4) and no
#: variant name. An in-game picture with the tile grid shows which variant is which: the curved
#: piece is the large one, and the end piece is the narrow one (its stones go over its sides).
PATH_SIZES = {"curved": (4, 4), "end": (1, 2)}


def split_name(name: str) -> tuple[str, list[str]]:
    """'Stone farm wall (capped, 2-tile 2)' -> ('stone farm wall', ['capped, 2-tile 2'])."""
    quals = []
    base = name.strip()
    while True:
        m = re.search(r"\s*\(([^()]*)\)$", base)
        if not m:
            break
        quals.insert(0, m.group(1).lower())
        base = base[:m.start()]
    return base.strip().lower(), quals


def area(s: tuple[int, int]) -> tuple[int, int]:
    return (s[0] * s[1], max(s))


def match_all(names: list[str], groups: dict[str, list[tuple[int, int]]]):
    """Return ({name: (w, h)}, {name: rule}, [names with no exact size], {name: object name})."""
    out: dict[str, tuple[int, int]] = {}
    rule: dict[str, str] = {}
    key_of: dict[str, str] = {}
    pending: dict[str, list[str]] = defaultdict(list)  # group key -> names that wait for elimination

    def group_key(base: str) -> str | None:
        for key in (base, ALIASES.get(base), re.sub(r" painting$", "", base), base.replace(" gilded", "")):
            if key and key in groups:
                return key
        return None

    for name in names:
        exact = groups.get(name.strip().lower())
        if exact and len(set(exact)) == 1:
            out[name], rule[name] = exact[0], "same name"
            key_of[name] = name.strip().lower()
            continue
        base, quals = split_name(name)
        key = group_key(base)
        if key is None:
            continue
        key_of[name] = key
        sizes = sorted(set(groups[key]), key=area)
        qual = " ".join(quals)
        tile = TILE.search(qual)
        if base.endswith("cobblestone path") and quals:
            want = PATH_SIZES.get(quals[0], (2, 2))
            if want in sizes:
                out[name], rule[name] = want, "variant by wiki picture"
        elif len(sizes) == 1:
            out[name], rule[name] = sizes[0], "same name" if not quals else "variant, one size"
        elif base in ONE_TILE_BASES and (1, 1) in sizes:
            out[name], rule[name] = (1, 1), "variant by size"
        elif tile:
            n = int(tile.group(1))
            hit = [s for s in sizes if max(s) == n]
            if len(hit) == 1:
                out[name], rule[name] = hit[0], "variant by size"
        elif re.search(r"\b(corner|post|small)\b", qual):
            out[name], rule[name] = sizes[0], "variant by size"
        elif re.search(r"\blarge\b", qual) and len(sizes) == 2:
            out[name], rule[name] = sizes[1], "variant by size"
        elif not quals and len(sizes) == 2 and any(split_name(o)[0] == base and "large" in o.lower() for o in names):
            # "Trellis archway" and "Trellis archway (large)": the plain name is the small one.
            out[name], rule[name] = sizes[0], "variant by size"
        if name not in out:
            pending[key].append(name)

    # Elimination: if the sizes that are left for a name group are all the same, use that size.
    by_key: dict[str, list[str]] = defaultdict(list)
    for name in names:
        key = group_key(split_name(name)[0])
        if key:
            by_key[key].append(name)
    for key, waiting in pending.items():
        left = Counter(groups[key])
        for name in by_key[key]:
            if name in out:
                left[out[name]] -= 1
        rest = [s for s, c in left.items() if c > 0]
        if len(rest) == 1 and sum(left[s] for s in rest) == len(waiting) and len(by_key[key]) == len(groups[key]):
            for name in waiting:
                out[name], rule[name] = rest[0], "variant by elimination"

    # Same type: "Eternal dresser" has no object of that name, but all dressers have one size.
    by_last: dict[str, set[tuple[int, int]]] = defaultdict(set)
    count_last: Counter[str] = Counter()
    for key, sizes in groups.items():
        last = key.split(" ")[-1]
        by_last[last].update(sizes)
        count_last[last] += 1
    for name in names:
        if name in out:
            continue
        last = split_name(name)[0].split(" ")[-1]
        if count_last[last] >= 3 and len(by_last[last]) == 1:
            out[name], rule[name] = next(iter(by_last[last])), "same type"

    return out, rule, [n for n in names if n not in out], key_of


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--cache", type=Path, default=ROOT / "cache" / "js5-16.jcache")
    ap.add_argument("--report", action="store_true")
    args = ap.parse_args()

    if not args.cache.exists():
        print(f"Cache file not found: {args.cache}\nCopy js5-16.jcache into cache/ first (close the game before the copy).")
        return 1
    furniture = json.loads((ROOT / "public" / "data" / "furniture.json").read_text(encoding="utf-8"))["items"]
    names = [row[0] for row in furniture]

    groups, total, failed = read_house_locs(args.cache)
    if failed:
        print(f"WARNING: {failed} of {total} objects could not be read. The game format has possibly changed; "
              "compare the opcode table with rsmv (see the top of this file).")
    sizes, rule, missing, key_of = match_all(names, groups)

    # The third value is the placement kind (0 normal, 1 on a wall, 2 floor cover). It is left out
    # when the objects of that name and size do not agree, or the size came from the "same type" rule.
    rows: dict[str, list[int]] = {}
    kinds = Counter()
    for n in sorted(sizes):
        row = list(sizes[n])
        found = KINDS[key_of[n]][sizes[n]] if n in key_of and rule[n] != "same type" else set()
        if len(found) == 1:
            row.append(next(iter(found)))
            kinds[row[2]] += 1
        rows[n] = row
    out = {
        "source": "RuneScape game cache, object definitions: [width, length, kind]. Kind: 0 normal, 1 on a wall, 2 floor cover.",
        "count": len(sizes),
        "sizes": rows,
    }
    target = ROOT / "public" / "data" / "sizes.json"
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    print(f"Objects read: {total}. House furniture names in the cache: {len(groups)}.")
    print(f"Furniture with an exact size: {len(sizes)} of {len(names)}.")
    for r, c in Counter(rule.values()).most_common():
        print(f"  {c:4}  {r}")
    print(f"Placement kind known: {sum(kinds.values())} (normal {kinds[NORMAL]}, wall {kinds[WALL]}, floor cover {kinds[FLOOR]}).")
    print(f"No exact size (the app keeps its estimate): {len(missing)}.")
    if args.report:
        for n in missing:
            print("   ", n)
        print("Matched by 'same type' (check these if in doubt):")
        for n in names:
            if rule.get(n) == "same type":
                print("   ", n, sizes[n])
    print(f"Wrote {target.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
