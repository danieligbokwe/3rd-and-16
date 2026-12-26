"""The README stays in step with the site's name."""

from pipeline.config import ROOT
from pipeline.readme import render_readme


def test_readme_is_up_to_date() -> None:
    assert (ROOT / "README.md").read_text(encoding="utf-8") == render_readme()
