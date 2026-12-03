#!/usr/bin/env python3
from pathlib import Path
import os
import shutil
import subprocess

here = Path(__file__).resolve().parent
src = here / "src"
dist = here / "dist"
dist.mkdir(exist_ok=True)
out = dist / "pak58_dir.vpk"

modlock = os.environ.get("MODLOCK", "modlock")
subprocess.run([modlock, "panorama", "compile", str(src), "--addon", "nightshiftsouldelta", "-o", str(out)], check=True)
subprocess.run([modlock, "vpk", "list", str(out)], check=True)
print("->", out)
