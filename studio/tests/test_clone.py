import pytest
from ops.clone import REQUIRED, check_clone
from ops.contract import contract_problem, read_contract_version


def test_ready_clone(make_clone):
    res = check_clone(str(make_clone()))
    assert res["ready"], res["problems"]
    assert res["contract"] == 2 and res["dirty"] is False


@pytest.mark.parametrize("rel", REQUIRED[1:])
def test_names_each_missing_file(make_clone, rel):
    res = check_clone(str(make_clone(skip=rel)))
    assert not res["ready"] and rel in res["missing"]
    assert any(rel in p for p in res["problems"])


@pytest.mark.parametrize("version,ok", [("1", False), ("2", True), ("3", False), (None, False)])
def test_contract_versions(make_clone, version, ok):
    res = check_clone(str(make_clone(version=version)))
    assert res["ready"] is ok
    if not ok:
        assert "supports 2" in " ".join(res["problems"])


def test_missing_skill_file_blocks(make_clone):
    res = check_clone(str(make_clone(skip=".kiro/skills/swiperkit-app-generator/SKILL.md")))
    assert not res["ready"] and res["contract"] is None


def test_missing_tool_named(make_clone):
    res = check_clone(str(make_clone()), which=lambda t: None if t == "pnpm" else "/bin/" + t)
    assert not res["ready"] and res["tools_missing"] == ["pnpm"]
    assert "pnpm" in res["problems"][0]


def test_not_a_folder_and_not_repo(tmp_path):
    assert not check_clone(str(tmp_path / "nope"))["ready"]
    assert not check_clone(str(tmp_path))["ready"]


def test_dirty_tree_is_reported(make_clone):
    root = make_clone()
    (root / "briefs/recycle/BRIEF.md").write_text("changed\n")
    assert check_clone(str(root))["dirty"] is True


def test_contract_helpers(tmp_path):
    f = tmp_path / "SKILL.md"
    assert read_contract_version(f) is None
    f.write_text("---\ncontract-version: x\n---\n")
    assert read_contract_version(f) is None
    assert contract_problem(None).startswith("Generator contract version none")
    assert contract_problem(2) is None
