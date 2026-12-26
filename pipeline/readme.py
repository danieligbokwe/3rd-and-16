"""Fill the site's name into the README, so a rename is one edit in site.config.json (D-005).

Reads:  site.config.json, README.template.md.
Writes: README.md.
Run:    uv run python -m pipeline.readme
"""

import json

from pipeline.config import ROOT


def render_readme() -> str:
    """The README text with the current site name."""
    name = json.loads((ROOT / "site.config.json").read_text(encoding="utf-8"))["name"]
    return (ROOT / "README.template.md").read_text(encoding="utf-8").replace("{{name}}", name)


if __name__ == "__main__":
    (ROOT / "README.md").write_text(render_readme(), encoding="utf-8", newline="\n")
