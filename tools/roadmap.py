"""Render the contributor task matrix from its machine-readable source."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def render():
    areas = json.loads((ROOT / "docs/tasks.json").read_text())
    lines = ["# Feature tracker", "", "Review open work in the [project index](https://github.com/datashi14/cubbie3d/issues/1). Each section links a development issue to its user-facing subtasks and verification files. Edit `docs/tasks.json` and run `python3 tools/roadmap.py` to update this page.", ""]
    issues = set()
    for area in areas:
        issue = area["issue"]
        if issue in issues:
            raise ValueError("Duplicate issue")
        issues.add(issue)
        lines.extend([f'## [{area["area"]}](https://github.com/datashi14/cubbie3d/issues/{issue})', ""])
        for status, task in area["tasks"]:
            if status not in ("done", "next"):
                raise ValueError(f"Unexpected task status {status}")
            check = "x" if status == "done" else " "
            lines.append(f"- [{check}] {task}")
        for path in area["tests"]:
            if not (ROOT / path).is_file():
                raise ValueError(f"Missing verification file {path}")
        links = " · ".join(f"[{Path(p).name}](../{p})" for p in area["tests"])
        lines.extend(["", "Verification files include " + links + ".", ""])
    return "\n".join(lines)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--check", action="store_true")
    output = ROOT / "docs/ROADMAP.md"
    expected = render()
    if args.parse_args().check:
        if not output.exists() or output.read_text() != expected:
            raise SystemExit("Regenerate docs/ROADMAP.md with python3 tools/roadmap.py")
    else:
        output.write_text(expected)
