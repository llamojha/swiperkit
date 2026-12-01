import pathlib
import shutil
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
FIX = pathlib.Path(__file__).resolve().parent / "fixtures"

SKILL = "---\nname: swiperkit-app-generator\ncontract-version: {v}\n---\n\n# skill\n"


def git(cwd, *args):
    subprocess.run(["git", "-C", str(cwd), *args], check=True, capture_output=True)


@pytest.fixture
def make_clone(tmp_path):
    """A temp git repo shaped like a SwiperKit clone (real briefs copied from the repo)."""
    def build(version="2", skip=None):
        root = tmp_path / "clone"
        shutil.copytree(FIX / "briefs", root / "briefs")
        skill = root / ".kiro/skills/swiperkit-app-generator/SKILL.md"
        skill.parent.mkdir(parents=True)
        if version is not None:
            skill.write_text(SKILL.format(v=version))
        else:
            skill.write_text("---\nname: x\n---\n")
        (root / "templates/next-app").mkdir(parents=True)
        (root / "templates/next-app/create-app.mjs").write_text("// stub\n")
        if skip:
            (root / skip).unlink()
        git(root, "init", "-q", "-b", "main")
        git(root, "-c", "user.email=t@t", "-c", "user.name=t", "add", "-A")
        git(root, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init")
        return root
    return build
