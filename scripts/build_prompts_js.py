"""Collect every idea's PROMPT.md into docs/data/prompts.js for the static site.

Run from the repo root after editing a prompt:  python scripts/build_prompts_js.py
Add --check to only report whether the site data is up to date.

PROMPT.md is the source of each prompt. This script does not need the generator
metadata, and export_ideas_js.py never touches prompts.js, so exporting the idea
data again cannot drop the prompts.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "data" / "prompts.js"

# The prompt is the one block fenced with four backticks, so it can hold ``` blocks
PROMPT_BLOCK = re.compile(r"^````text\n(.*?)\n````$", re.MULTILINE | re.DOTALL)

prompts = {}
problems = []
for folder in sorted(ROOT.glob("[0-9][0-9]-*")):
    source = folder / "PROMPT.md"
    if not source.is_file():
        problems.append(f"  {folder.name}: PROMPT.md is missing")
        continue
    blocks = PROMPT_BLOCK.findall(source.read_text(encoding="utf-8"))
    if len(blocks) != 1 or not blocks[0].strip():
        problems.append(f"  {folder.name}: expected one ````text block in PROMPT.md, found {len(blocks)}")
        continue
    prompts[int(folder.name[:2])] = blocks[0]

# Stop before writing, so a broken prompt never replaces good site data
if problems:
    sys.exit("error: fix these prompts first:\n" + "\n".join(problems))

content = "window.PROMPTS = " + json.dumps(prompts, ensure_ascii=False, indent=2).replace("</", "<\\/") + ";\n"

if "--check" in sys.argv[1:]:
    if not OUT.is_file() or OUT.read_text(encoding="utf-8") != content:
        sys.exit("error: docs/data/prompts.js is out of date. Run python scripts/build_prompts_js.py")
    print(f"docs/data/prompts.js is up to date ({len(prompts)} prompts)")
else:
    OUT.write_text(content, encoding="utf-8", newline="\n")
    print(f"wrote {len(prompts)} prompts -> docs/data/prompts.js ({OUT.stat().st_size // 1024} KB)")
