import json

import pytest
from ops.brief import validate_brief
from ops.catalogue import CatalogueError, read_catalogue, read_entry

from conftest import FIX


def test_two_entries_from_real_briefs():
    entries = read_catalogue(FIX)
    assert [e["id"] for e in entries] == ["recycle", "rehearsal"]
    recycle = entries[0]
    assert recycle["title"] == "Which Bin?" and recycle["records"] == 54
    assert recycle["licence"].startswith("Open Government Licence")
    assert recycle["attribution"].startswith("Contains information licensed")
    assert entries[1]["licence"].startswith("CC0")


def test_missing_licence_fails(tmp_path):
    (tmp_path / "briefs/recycle").mkdir(parents=True)
    (tmp_path / "briefs/recycle/BRIEF.md").write_text("# Brief: X\n\n## Dataset\n")
    (tmp_path / "briefs/recycle/sample.json").write_text("[]")
    with pytest.raises(CatalogueError, match="licence"):
        read_entry(tmp_path, "recycle")


def test_short_sample_fails(tmp_path):
    (tmp_path / "briefs/recycle").mkdir(parents=True)
    (tmp_path / "briefs/recycle/BRIEF.md").write_text((FIX / "briefs/recycle/BRIEF.md").read_text())
    (tmp_path / "briefs/recycle/sample.json").write_text(json.dumps([{}] * 39))
    with pytest.raises(CatalogueError, match="39"):
        read_entry(tmp_path, "recycle")


def test_unknown_dataset():
    with pytest.raises(CatalogueError):
        read_entry(FIX, "../etc")


GOOD = "# Brief: Q\nApp id: bin-sorter\n\n## Audience\nx\n\n## Decision\nx\n\n## Dataset\nLicence: CC0\n"


def test_brief_valid():
    res = validate_brief(GOOD)
    assert res["ok"] and res["appId"] == "bin-sorter"


@pytest.mark.parametrize("text,needle", [
    ("", "empty"),
    (GOOD.replace("## Audience\nx\n\n", ""), "Audience"),
    (GOOD.replace("## Decision\nx\n\n", ""), "Decision"),
    (GOOD.replace("App id: bin-sorter\n", ""), "App id"),
    (GOOD.replace("bin-sorter", "Bad;Id"), "does not match"),
    (GOOD.replace("Licence: CC0", "nothing"), "licence"),
    (GOOD.replace("# Brief: Q", "Q"), "heading"),
])
def test_brief_one_defect_each(text, needle):
    res = validate_brief(text)
    assert not res["ok"]
    assert any(needle in p for p in res["problems"]), res["problems"]


def test_real_catalogue_brief_needs_app_id_line():
    res = validate_brief((FIX / "briefs/recycle/BRIEF.md").read_text())
    assert not res["ok"] and res["problems"] == ["Missing 'App id: <id>' line."]
    fixed = (FIX / "briefs/recycle/BRIEF.md").read_text().replace("# Brief: Which Bin?\n", "# Brief: Which Bin?\nApp id: bin-sorter\n", 1)
    assert validate_brief(fixed)["ok"]
