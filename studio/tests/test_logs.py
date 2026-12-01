import pathlib

from ops.logs import parse_generation, parse_report, read_run_files

from conftest import FIX


def gen(name):
    return parse_generation((FIX / name).read_text())


def test_generated_log():
    res = gen("generated.GENERATION.md")
    assert res["state"] == "generated" and res["valid"]
    assert "Decisions" in res["sections"] and "Build iterations" in res["sections"] and "Tests" in res["sections"]
    assert "Mode `classification`" in res["sections"]["Decisions"]


def test_core_gap_log_shows_gaps():
    res = gen("core-gap.GENERATION.md")
    assert res["state"] == "core-gap" and res["valid"]
    assert "Trait from the difference of two fields" in res["sections"]["Gaps"]


def test_needs_input_log_names_missing_piece():
    res = gen("needs-input.GENERATION.md")
    assert res["state"] == "needs-input" and res["valid"]
    assert "Licence missing" in res["sections"]["Gaps"]


def test_missing_or_invalid_state():
    assert parse_generation("# x\n")["valid"] is False
    bad = parse_generation("State: done\n")
    assert bad["state"] == "done" and bad["valid"] is False
    assert parse_generation("")["state"] is None


def test_report_counts():
    res = parse_report((FIX / "generated.deck.report.json").read_text())
    assert res["counts"] == {"read": 54, "filteredOut": 12, "dropped": 0, "candidates": 42, "requested": 24, "selected": 24}
    assert res["warnings"] == []


def test_report_warnings_and_garbage():
    res = parse_report('{"deck":{"counts":{"read":3}},"warnings":[{"code":"shortfall","message":"m","count":2}]}')
    assert res["warnings"] == [{"code": "shortfall", "message": "m", "count": 2}]
    assert parse_report("not json") == {"error": "unreadable report"}
    assert parse_report("[]") == {"error": "unreadable report"}


def test_script_text_stays_text(tmp_path):
    (tmp_path / "GENERATION.md").write_text("State: generated\n\n## Gaps\n<script>alert(1)</script>\n")
    res = read_run_files(tmp_path)
    assert res["log"]["sections"]["Gaps"] == "<script>alert(1)</script>"


def test_file_presence_and_unreadable_log(tmp_path):
    assert read_run_files(tmp_path)["files"] == {"GENERATION.md": False, "deck.json": False, "deck.report.json": False}
    (tmp_path / "GENERATION.md").write_text("garbage")
    (tmp_path / "deck.json").write_text("{}")
    res = read_run_files(tmp_path)
    assert res["files"]["deck.json"] and res["log"]["valid"] is False and res["raw"] == "garbage"
