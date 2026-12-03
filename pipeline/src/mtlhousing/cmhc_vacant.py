"""CMHC Rental Market Survey Data Tables (Excel), Montréal, October 2025 (M6c.3).

Two tables of the same workbook, both Row / Apartment, by zone and bedroom type:

- **3.1.9** average rents of *vacant* and *occupied* units. CMHC: the rent of a vacant unit
  "is also referred to as 'asking' rent, that is, the rent the owner or property manager is
  asking for the unit" (Rental Market Survey methodology).
- **3.1.2** average rents of all units, October 2024 and October 2025 columns. The October 2025
  values are the ones HMIP exports (source 8); vacant_check refuses to run if they differ.

Read with the standard library (an .xlsx is a zip of XML), so the pipeline needs no Excel
package. The sheets are laid out as

    title row      "3.1.9 Private Row (Townhouse) and Apartment Average Rents ($) of Vacant ..."
    unit row       Studio | 1 Bedroom | 2 Bedroom | 3 Bedroom + | Total (one block per unit)
    header row     "Zone", then the block's sub-columns
    data rows      "Zone N - <name>", group rows ("Montréal Island (Zones 1-18)", skipped),
                   and "Montréal CMA"
    notes          one cell per row (quality indicators, source)

Grades as in cmhc_rent: a excellent, b very good, c good, d poor (use with caution); "**"
suppressed. Each grade is a bound on the estimate's coefficient of variation (GRADE_MAX_CV).
"""

from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pandas as pd

UNITS = ["studio", "1br", "2br", "3br_plus", "total"]  # same keys as cmhc_rent
UNIT_HEADS = ["Studio", "1 Bedroom", "2 Bedroom", "3 Bedroom +", "Total"]
GRADES = {"a", "b", "c", "d"}
SUPPRESSED = "**"
CMA_ROW = "Montréal CMA"
# CMHC, Methodology for Rental Market Survey, "Reliability codes for averages and totals":
# a CV <= 2.5%, b <= 5%, c <= 7.5%, d <= 10%; above 10% the value is suppressed.
GRADE_MAX_CV = {"a": 0.025, "b": 0.05, "c": 0.075, "d": 0.10}

VACANT_SHEET = "Table 3.1.9"
VACANT_TITLE = (
    "3.1.9 Private Row (Townhouse) and Apartment Average Rents ($) of Vacant and Occupied "
    "Units by Zone and Bedroom Type"
)
VACANT_BLOCK = ["Vacant Units", "", "Occupied Units", "", "Y/N"]
ALL_SHEET = "Table 3.1.2"
ALL_TITLE = (
    "3.1.2 Private Row (Townhouse) and Apartment Average Rents ($), by Zone and Bedroom Type"
)
ALL_COLUMN = "Oct-25"  # the survey period's column in 3.1.2

_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
_ZONE = re.compile(r"^Zone (\d+) - (.+)$")


def _col_index(ref: str) -> int:
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_sheet(path: Path, sheet: str) -> list[list[str]]:
    """The non-empty rows of one sheet, each as a list of cell texts ("" for an empty cell)."""
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(f"{_NS}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{_NS}t")))
        book = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        targets = {r.get("Id"): r.get("Target") for r in rels}
        found = [s for s in book.iter(f"{_NS}sheet") if s.get("name") == sheet]
        if not found:
            raise ValueError(f"{path.name}: no sheet {sheet!r}")
        target = targets[found[0].get(_REL)].lstrip("/")
        xml = z.read(target if target.startswith("xl/") else f"xl/{target}")

    rows = []
    for row in ET.fromstring(xml).iter(f"{_NS}row"):
        cells: dict[int, str] = {}
        for c in row.iter(f"{_NS}c"):
            v = c.find(f"{_NS}v")
            if c.get("t") == "s" and v is not None:
                text = shared[int(v.text)]
            elif c.get("t") == "inlineStr":
                text = "".join(t.text or "" for t in c.iter(f"{_NS}t"))
            else:
                text = v.text if v is not None and v.text is not None else ""
            if text.strip():
                cells[_col_index(c.get("r"))] = text.strip()
        if cells:
            rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
    return rows


def _value(text: str, grade: str, where: str) -> tuple[float, str | None]:
    grade = grade.strip().lower()
    if text == SUPPRESSED:
        if grade:
            raise ValueError(f"{where}: suppressed value with grade {grade!r}")
        return math.nan, None
    if grade not in GRADES:
        raise ValueError(f"{where}: value {text!r} has grade {grade!r}")
    return float(text.replace(",", "")), grade


def _table(path: Path, sheet: str, title: str, block: list[str]):
    """Check the title and header; yield (row label, its cells per unit block)."""
    rows = read_sheet(path, sheet)
    head = next((i for i, r in enumerate(rows) if r[0] == "Zone"), None)
    if head is None or head == 0:
        raise ValueError(f"{path.name}, {sheet}: no 'Zone' header row")
    titles = [r[0] for r in rows[:head] if r and r[0]]
    if not any(t.startswith(title) for t in titles):
        raise ValueError(f"{path.name}, {sheet}: title is {titles[:1]}, expected {title!r}...")
    width = len(block)
    full = 1 + width * len(UNITS)  # rows stop at their last non-empty cell
    units, header = (r + [""] * (full - len(r)) for r in (rows[head - 1], rows[head]))
    for k, name in enumerate(UNIT_HEADS):
        at = 1 + k * width
        if units[at : at + 1] != [name] or header[at : at + width] != block:
            raise ValueError(f"{path.name}, {sheet}: unexpected header around {name!r}")
    for r in rows[head + 1 :]:
        if sum(1 for x in r if x) <= 1:  # notes: one cell per row
            break
        r = r + [""] * (full - len(r))
        yield titles, r[0], [r[1 + k * width : 1 + (k + 1) * width] for k in range(len(UNITS))]


def _split(path: Path, sheet: str, records: list[dict], cma_records: list[dict]):
    zones = pd.DataFrame(records)
    if zones.empty:
        raise ValueError(f"{path.name}, {sheet}: no zone rows")
    if zones.duplicated(["zone", "unit"]).any():
        raise ValueError(f"{path.name}, {sheet}: a zone is listed twice")
    if not cma_records:
        raise ValueError(f"{path.name}, {sheet}: no {CMA_ROW} row")
    return zones, pd.DataFrame(cma_records)


def read_vacant(path: Path, period: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Table 3.1.9. Returns (zones, cma), long format: zone, zone_number, unit, vacant,
    vacant_grade, occupied, occupied_grade (cma: without zone columns). Group rows such as
    "Montréal Island (Zones 1-18)" are skipped."""
    records, cma = [], []
    for titles, label, blocks in _table(path, VACANT_SHEET, VACANT_TITLE, VACANT_BLOCK):
        if not any(t.startswith(VACANT_TITLE) and f"({period})" in t for t in titles):
            raise ValueError(f"{path.name}: title does not name the period ({period})")
        m = _ZONE.match(label)
        if not m and label != CMA_ROW:
            continue
        for unit, (vac, vg, occ, og, _yn) in zip(UNITS, blocks, strict=True):
            where = f"{path.name}, {VACANT_SHEET}, {label}, {unit}"
            v, vgr = _value(vac, vg, where + " vacant")
            o, ogr = _value(occ, og, where + " occupied")
            rec = {
                "unit": unit,
                "vacant": v,
                "vacant_grade": vgr,
                "occupied": o,
                "occupied_grade": ogr,
            }
            if m:
                records.append({"zone": m.group(2), "zone_number": int(m.group(1)), **rec})
            else:
                cma.append(rec)
    return _split(path, VACANT_SHEET, records, cma)


def read_all_units(path: Path) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Table 3.1.2, the October 2025 column. Returns (zones, cma): zone, zone_number, unit,
    rent, grade (cma: unit, rent, grade)."""
    block = ["Oct-24", "", ALL_COLUMN, ""]
    records, cma = [], []
    for _titles, label, blocks in _table(path, ALL_SHEET, ALL_TITLE, block):
        m = _ZONE.match(label)
        if not m and label != CMA_ROW:
            continue
        for unit, (_prev, _pg, value, grade) in zip(UNITS, blocks, strict=True):
            rent, g = _value(value, grade, f"{path.name}, {ALL_SHEET}, {label}, {unit}")
            rec = {"unit": unit, "rent": rent, "grade": g}
            if m:
                records.append({"zone": m.group(2), "zone_number": int(m.group(1)), **rec})
            else:
                cma.append(rec)
    return _split(path, ALL_SHEET, records, cma)
