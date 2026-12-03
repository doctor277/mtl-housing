import math
import zipfile
from xml.sax.saxutils import escape

import pandas as pd
import pytest

from mtlhousing import cmhc_vacant

VACANT_TITLE = (
    "3.1.9 Private Row (Townhouse) and Apartment Average Rents ($) of Vacant and Occupied "
    "Units by Zone and Bedroom Type - Montréal CMA (October 2025)"
)
ALL_TITLE = (
    "3.1.2 Private Row (Townhouse) and Apartment Average Rents ($), by Zone and Bedroom "
    "Type - Montréal CMA"
)
UNIT_HEADS = ["Studio", "1 Bedroom", "2 Bedroom", "3 Bedroom +", "Total"]


def _col(i: int) -> str:
    s = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def _sheet_xml(rows: list[list], shared: list[str] | None = None) -> str:
    """Text cells inline, or, with `shared`, as indexes into sharedStrings.xml like Excel
    writes them (the list is filled as cells are written)."""
    out = []
    for n, row in enumerate(rows, start=1):
        cells = []
        for i, v in enumerate(row):
            if v is None or v == "":
                continue
            ref = f"{_col(i)}{n}"
            if isinstance(v, (int, float)):
                cells.append(f'<c r="{ref}"><v>{v}</v></c>')
            elif shared is not None:
                shared.append(v)
                cells.append(f'<c r="{ref}" t="s"><v>{len(shared) - 1}</v></c>')
            else:
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(v)}</t></is></c>')
        out.append(f'<row r="{n}">{"".join(cells)}</row>')
    return (
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"<sheetData>{''.join(out)}</sheetData></worksheet>"
    )


def _xlsx(path, sheets: dict[str, list[list]], shared_strings: bool = False):
    """A minimal workbook: only what cmhc_vacant reads (clearly fake data). With
    `shared_strings`, text goes in xl/sharedStrings.xml, as in a workbook saved by Excel."""
    main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    names = list(sheets)
    with zipfile.ZipFile(path, "w") as z:
        z.writestr(
            "xl/workbook.xml",
            f'<workbook xmlns="{main}" xmlns:r="{rel}"><sheets>'
            + "".join(
                f'<sheet name="{n}" sheetId="{i + 1}" r:id="rId{i + 1}"/>'
                for i, n in enumerate(names)
            )
            + "</sheets></workbook>",
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(
                f'<Relationship Id="rId{i + 1}" Target="/xl/worksheets/sheet{i + 1}.xml"/>'
                for i in range(len(names))
            )
            + "</Relationships>",
        )
        shared: list[str] | None = [] if shared_strings else None
        for i, n in enumerate(names):
            z.writestr(f"xl/worksheets/sheet{i + 1}.xml", _sheet_xml(sheets[n], shared))
        if shared is not None:
            z.writestr(
                "xl/sharedStrings.xml",
                f'<sst xmlns="{main}">'
                + "".join(f"<si><t>{escape(s)}</t></si>" for s in shared)
                + "</sst>",
            )
    return path


def _vacant_row(name, cells):
    """cells: per unit (vacant, grade, occupied, grade, yn); None = suppressed."""
    row = [name]
    for c in cells:
        if c is None:
            row += ["**", "", "**", "", "**"]
        else:
            row += list(c)
    return row


def _vacant_sheet(title=VACANT_TITLE, zones=None, cma=True):
    full = (1000, "a", 900, "a", "Y")
    zones = zones or [
        _vacant_row(
            "Zone 1 - Z",
            [(1100, "b", 950, "a", "Y"), (1300, "c", 1100, "b", "Y"), None, None, full],
        ),
        _vacant_row("Zone 2 - Y", [None, (1200, "d", 1150, "a", "N"), full, None, full]),
        _vacant_row("Island (Zones 1-2)", [full] * 5),
    ]
    return [
        [None],
        [title],
        [None],
        ["Y/N: Are the average rents of vacant units statistically higher ...?"],
        [None],
        [
            "",
            "Studio",
            "",
            "",
            "",
            "",
            "1 Bedroom",
            "",
            "",
            "",
            "",
            "2 Bedroom",
            "",
            "",
            "",
            "",
            "3 Bedroom +",
            "",
            "",
            "",
            "",
            "Total",
        ],
        ["Zone"] + ["Vacant Units", "", "Occupied Units", "", "Y/N"] * 5,
        *zones,
        *(
            [
                _vacant_row(
                    "Montréal CMA",
                    [
                        (1000, "b", 900, "a", "Y"),
                        (1250, "b", 1100, "a", "Y"),
                        (1600, "b", 1300, "a", "Y"),
                        None,
                        full,
                    ],
                )
            ]
            if cma
            else []
        ),
        [None],
        ["Quality Indicators:"],
        ["** Data suppressed"],
    ]


def _all_sheet(title=ALL_TITLE, zone1_studio="1,000"):
    def row(name, values):
        r = [name]
        for v in values:  # (oct24, g, oct25, g)
            r += list(v) if v else ["**", "", "**", ""]
        return r

    return [
        [None],
        [None],
        [title],
        [None],
        [None],
        [
            "",
            "Studio",
            "",
            "",
            "",
            "1 Bedroom",
            "",
            "",
            "",
            "2 Bedroom",
            "",
            "",
            "",
            "3 Bedroom +",
            "",
            "",
            "",
            "Total",
        ],
        ["Zone"] + ["Oct-24", "", "Oct-25", ""] * 5,
        row(
            "Zone 1 - Z",
            [
                ("900", "a", zone1_studio, "a"),
                ("1,000", "a", "1,150", "b"),
                None,
                None,
                ("1", "a", "1,100", "a"),
            ],
        ),
        row(
            "Zone 2 - Y",
            [
                None,
                ("1,000", "a", "1,100", "a"),
                ("1", "a", "1,450", "c"),
                None,
                ("1", "a", "1,200", "a"),
            ],
        ),
        row(
            "Montréal CMA",
            [
                ("1", "a", "950", "a"),
                ("1", "a", "1,120", "a"),
                ("1", "a", "1,350", "a"),
                ("1", "a", "1,700", "a"),
                ("1", "a", "1,280", "a"),
            ],
        ),
    ]


@pytest.fixture
def book(tmp_path):
    return _xlsx(
        tmp_path / "t.xlsx",
        {"Table of Contents": [["x"]], "Table 3.1.2": _all_sheet(), "Table 3.1.9": _vacant_sheet()},
    )


def test_reads_vacant_rents_by_zone_without_aggregates(book):
    zones, cma = cmhc_vacant.read_vacant(book, "October 2025")
    z = zones.set_index(["zone", "unit"])
    assert set(zones["zone"]) == {"Z", "Y"}  # "Zone 1 - " stripped, "Island (...)" skipped
    assert z.loc[("Z", "1br"), "vacant"] == 1300
    assert z.loc[("Z", "1br"), "vacant_grade"] == "c"
    assert z.loc[("Z", "1br"), "occupied"] == 1100
    s = z.loc[("Y", "studio")]
    assert math.isnan(s["vacant"]) and pd.isna(s["vacant_grade"])
    assert z.loc[("Y", "1br"), "vacant_grade"] == "d"
    assert cma.set_index("unit").loc["2br", "vacant"] == 1600


def test_reads_text_from_shared_strings_as_excel_saves_it(tmp_path):
    # The real workbook keeps its text in sharedStrings.xml (review, M6c.3).
    path = _xlsx(
        tmp_path / "s.xlsx",
        {"Table 3.1.2": _all_sheet(), "Table 3.1.9": _vacant_sheet()},
        shared_strings=True,
    )
    zones, cma = cmhc_vacant.read_vacant(path, "October 2025")
    assert set(zones["zone"]) == {"Z", "Y"}
    assert zones.set_index(["zone", "unit"]).loc[("Z", "1br"), "vacant_grade"] == "c"
    all_zones, _ = cmhc_vacant.read_all_units(path)
    assert all_zones.set_index(["zone", "unit"]).loc[("Z", "1br"), "rent"] == 1150


def test_reads_all_unit_rents_of_the_survey_period(book):
    zones, cma = cmhc_vacant.read_all_units(book)
    z = zones.set_index(["zone", "unit"])
    assert z.loc[("Z", "1br"), "rent"] == 1150  # Oct-25, not Oct-24
    assert z.loc[("Z", "1br"), "grade"] == "b"
    assert math.isnan(z.loc[("Z", "2br"), "rent"])
    assert cma.set_index("unit").loc["studio", "rent"] == 950


@pytest.mark.parametrize(
    "title",
    [
        VACANT_TITLE.replace("October 2025", "October 2024"),
        VACANT_TITLE.replace("Row (Townhouse) and Apartment", "Apartment"),
    ],
)
def test_refuses_another_period_or_structure_type(tmp_path, title):
    path = _xlsx(tmp_path / "t.xlsx", {"Table 3.1.9": _vacant_sheet(title=title)})
    with pytest.raises(ValueError, match="title"):
        cmhc_vacant.read_vacant(path, "October 2025")


def test_refuses_a_missing_cma_total(tmp_path):
    path = _xlsx(tmp_path / "t.xlsx", {"Table 3.1.9": _vacant_sheet(cma=False)})
    with pytest.raises(ValueError, match="Montréal CMA"):
        cmhc_vacant.read_vacant(path, "October 2025")


def test_refuses_a_grade_on_a_suppressed_cell(tmp_path):
    bad = _vacant_row("Zone 1 - Z", [("**", "b", 900, "a", "**")] + [None] * 4)
    path = _xlsx(tmp_path / "t.xlsx", {"Table 3.1.9": _vacant_sheet(zones=[bad])})
    with pytest.raises(ValueError, match="suppressed"):
        cmhc_vacant.read_vacant(path, "October 2025")


def test_grade_bounds_are_cmhcs():
    # CMHC RMS methodology, "Reliability codes for averages and totals" (CV upper bounds).
    assert cmhc_vacant.GRADE_MAX_CV == {"a": 0.025, "b": 0.05, "c": 0.075, "d": 0.10}
