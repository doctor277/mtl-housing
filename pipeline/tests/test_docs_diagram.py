"""The README's diagram (docs/diagrams/): two theme versions that must stay the same drawing."""

import re
import xml.etree.ElementTree as ET

from mtlhousing import config

DIAGRAMS = config.REPO_ROOT / "docs" / "diagrams"
SVG = "{http://www.w3.org/2000/svg}"


def without_style(path) -> list[tuple]:
    """Every element of the drawing in order (tag, attributes, text), minus the <style> block,
    which is the only thing the light and dark files may differ in."""
    root = ET.parse(path).getroot()
    return [
        (el.tag, sorted(el.attrib.items()), (el.text or "").strip())
        for el in root.iter()
        if el.tag != f"{SVG}style"
    ]


def test_light_and_dark_are_the_same_drawing():
    light = without_style(DIAGRAMS / "pipeline-light.svg")
    dark = without_style(DIAGRAMS / "pipeline-dark.svg")
    assert light == dark


def test_readme_shows_the_diagram_in_both_themes():
    readme = (config.REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert 'srcset="docs/diagrams/pipeline-dark.svg"' in readme
    assert 'src="docs/diagrams/pipeline-light.svg"' in readme


def test_readme_does_not_mention_the_coding_tools():
    # Owner's rule: the README never says the project was built with Claude Code or AI.
    readme = (config.REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert not re.search(r"claude", readme, re.IGNORECASE)
    assert not re.search(r"\bAI\b|artificial intelligence|\bLLM", readme)
