"""Run the documentation checks and the dependency-free regression suites."""
from pathlib import Path
import os
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parent
node = os.getenv("NODE") or shutil.which("node")
if not node:
    raise SystemExit("Install Node.js 20+ or set NODE to the executable for the verification suite.")
env = {**os.environ, "PATH": str(Path(node).resolve().parent) + os.pathsep + os.environ.get("PATH","")}
def run(*args):
    subprocess.run(args, cwd=root, env=env, check=True)

run(sys.executable,"tools/roadmap.py","--check")
run(sys.executable,"-m","unittest","discover","-s","tests","-p","*_test.py","-v")
run(node,"--test",*[str(p.relative_to(root)) for p in sorted((root/"tests").glob("*.mjs"))])
