import os

import pytest
from ops.safe import UnsafeInput, resolve_within, run, validate_name


@pytest.mark.parametrize("name", ["ab", "which-bin", "a1", "a" * 31])
def test_valid_names(name):
    assert validate_name(name) == name


@pytest.mark.parametrize("name", ["a", "A1", "a;b", "a/b", "../x", "-ab", "ab-", "a--b", "a" * 32, "", None, 5, "a b", "a\nb"])
def test_invalid_names(name):
    with pytest.raises(UnsafeInput):
        validate_name(name)


def test_resolve_within_accepts_child(tmp_path):
    assert resolve_within(tmp_path, "a/b") == (tmp_path / "a/b").resolve()


@pytest.mark.parametrize("bad", ["../x", "a/../../x", "/etc/passwd"])
def test_resolve_within_rejects_escape(tmp_path, bad):
    with pytest.raises(UnsafeInput):
        resolve_within(tmp_path, bad)


def test_resolve_within_rejects_symlink_escape(tmp_path):
    outside = tmp_path / "outside"
    outside.mkdir()
    root = tmp_path / "root"
    root.mkdir()
    os.symlink(outside, root / "link")
    with pytest.raises(UnsafeInput):
        resolve_within(root, "link/file")


def test_run_uses_argument_list_not_shell(tmp_path):
    hostile = "x; touch pwned"
    res = run(["echo", hostile], tmp_path)
    assert res.out.strip() == hostile
    assert not (tmp_path / "pwned").exists()


def test_run_rejects_string_and_empty(tmp_path):
    for bad in ("echo hi", [], [1]):
        with pytest.raises(UnsafeInput):
            run(bad, tmp_path)


def test_run_timeout_and_missing_command(tmp_path):
    assert run(["sleep", "5"], tmp_path, timeout=0.2).timed_out
    assert run(["definitely-not-a-command-xyz"], tmp_path).code == 127
