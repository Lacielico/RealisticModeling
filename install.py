#!/usr/bin/env python3
"""Copy this skill into the folder your AI coding tool reads. Needs only Python 3.8 or newer.

python install.py --list                     show tools and folders
python install.py codex                      install for you, in every project
python install.py cursor --project ../app    install for one project
python install.py shared                     one copy for all tools that read ~/.agents/skills
"""

import argparse, shutil, sys
from pathlib import Path

NAME, SRC = "realistic-modeling", Path(__file__).resolve().parent
# tool: (folder inside a project, folder inside your home)
TOOLS = {
    "shared": (".agents/skills", ".agents/skills"),
    "claude": (".claude/skills", ".claude/skills"),
    "codex": (".agents/skills", ".agents/skills"),
    "cursor": (".cursor/skills", ".cursor/skills"),
    "gemini": (".gemini/skills", ".gemini/skills"),
    "copilot": (".github/skills", ".copilot/skills"),
}
TAKE = ["SKILL.md", "AGENTS.md", "README.md", "LICENSE.md", "references", "scripts", "assets"]
SKIP = shutil.ignore_patterns("node_modules", "__pycache__", "*.pyc", "plan.json", "package-lock.json")


def install(tool, project=None, home=None):
    root = Path(project).resolve() / TOOLS[tool][0] if project else (Path(home) if home else Path.home()) / TOOLS[tool][1]
    dest = root / NAME
    if dest.resolve() == SRC:
        sys.exit("This copy is already in the right folder.")
    if dest.exists():
        if not (dest / "SKILL.md").exists() or f"name: {NAME}" not in (dest / "SKILL.md").read_text(encoding="utf-8"):
            sys.exit(f"{dest} holds something else. Move it first; nothing was changed.")
        print("Updating files in the existing copy (your own extra files stay).")
    for item in TAKE:
        a, b = SRC / item, dest / item
        if a.is_dir():
            shutil.copytree(a, b, ignore=SKIP, dirs_exist_ok=True)
        else:
            b.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(a, b)
    print(
        f"Installed in {dest}\nStart a new chat in your tool and ask, for example: make a realistic misty lake background for my website"
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("tool", nargs="?", choices=TOOLS)
    p.add_argument("--project", help="install only for this project folder")
    p.add_argument("--home", help=argparse.SUPPRESS)  # used by tests
    p.add_argument("--list", action="store_true")
    o = p.parse_args()
    if o.list or not o.tool:
        print(f"{'tool':9}{'one project':20}for you")
        for k, (a, b) in TOOLS.items():
            print(f"{k:9}{a:20}~/{b}")
    else:
        if o.project and not Path(o.project).is_dir():
            sys.exit(f"No such folder: {o.project}")
        install(o.tool, o.project, o.home)
