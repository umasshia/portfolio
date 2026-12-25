#!/usr/bin/env python3
"""tools/polyneon.py <ptchwrk repo>: copy the PolyNeon thread colors, and Ptchwrk's own matches to test against.

Writes src/data/polyneon.js and tests/polyneon-cases.json, both with the commit they came from. Run it by hand
when Ptchwrk's colors or matching rules change; `git diff` then shows what moved. Needs numpy and Pillow, which
Ptchwrk's module imports.
"""
import json
import random
import re
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # leave no __pycache__ in the other repo

SOURCES = ["backend/data/madeira_colors.json", "backend/scripts/extract_colors.py"]
HERE = Path(__file__).resolve().parent.parent


def git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, text=True).stdout.strip()


def ties(colors, threads):
    """Dark colors exactly as far from 1800 as from their nearest other thread: where the preferred code decides."""
    def lab(code_or_hex):
        return colors.rgb_to_lab(colors.hex_to_rgb(code_or_hex))
    preferred = lab(next(t["hex"] for t in threads if t["code"] == "1800"))
    near = [lab(t["hex"]) for t in threads if t["code"] != "1800"]
    near = [other for other in near if colors.delta_e_cie76(preferred, other) < 15]
    found, tried = [], 0
    for r in range(0, 48, 3):
        for g in range(0, 48, 3):
            for b in range(0, 48, 3):
                tried += 1
                target = lab(f"#{r:02x}{g:02x}{b:02x}")
                if colors.delta_e_cie76(target, preferred) == min(colors.delta_e_cie76(target, o) for o in near):
                    found.append(f"#{r:02x}{g:02x}{b:02x}")
    print(f"{len(found)} ties with 1800" if found else f"no tie in {tried} colors")
    return found


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    repo = Path(sys.argv[1]).expanduser().resolve()
    if git(repo, "status", "--porcelain", "--", *SOURCES):
        sys.exit("refused: the source files differ from the repo's last commit")
    commit = git(repo, "rev-parse", "--short=12", "HEAD")
    sys.path.insert(0, str(repo / "backend/scripts"))
    import extract_colors as colors

    threads = colors.polyneon_threads()
    for thread in threads:
        if not re.fullmatch(r"\d{4}", thread["code"]) or not re.fullmatch(r"#[0-9a-f]{6}", thread["hex"]):
            sys.exit(f"refused: unexpected thread {thread!r}")
    rows = ",\n".join("  " + json.dumps([t["code"], t["name"], t["hex"]], ensure_ascii=False) for t in threads)
    (HERE / "src/data/polyneon.js").write_text(
        "// Madeira's PolyNeon threads: number, name (some have none), color on a screen.\n"
        f"// Written by tools/polyneon.py from ptchwrk {commit}. Not edited by hand.\n"
        f"export const polyneon = [\n{rows},\n];\n", encoding="utf-8")

    badge = re.findall(r'fill="(#[0-9A-Fa-f]{6})"', (HERE / "public/img/stitch-badge.svg").read_text())
    pick = random.Random(1800)
    wanted = [
        *badge, "#FFFFFF", "#ffffff", "#FFFFFE", "#000000", "#202020", "#555555", "#808080", "#aaaaaa", "#dddddd",
        "#0000ff", "#0000aa", "#0033cc", "#1a00ff", "#4000ff", "#191f1d", "#1b1f20", "#101312", "#0a0a0c",
        *(t["hex"] for t in threads), *ties(colors, threads),
        *(f"#{pick.randrange(1 << 24):06x}" for _ in range(300)),
    ]
    cases = []
    for color in dict.fromkeys(wanted):
        match = colors.find_best_polyneon(color)
        cases.append([color, match["code"], match["delta_e"]])
    body = ",\n".join("    " + json.dumps(case) for case in cases)
    (HERE / "tests/polyneon-cases.json").write_text(
        f'{{\n  "source": "ptchwrk {commit}, find_best_polyneon",\n  "cases": [\n{body}\n  ]\n}}\n', encoding="utf-8")
    print(f"{len(threads)} threads, {sum(not t['name'] for t in threads)} without a name, {len(cases)} cases, from {commit}")


main()
