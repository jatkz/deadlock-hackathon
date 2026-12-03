#!/usr/bin/env python3
import argparse
import json
from pathlib import Path
import os
import shutil
import subprocess
from tempfile import TemporaryDirectory

from replay_breakdown import load_replay_breakdown


def main():
    parser = argparse.ArgumentParser(description="Build the Night Shift Soul Delta VPK.")
    parser.add_argument("--match-id", type=int, help="Embed soul-source snapshots for a public replay.")
    args = parser.parse_args()

    here = Path(__file__).resolve().parent
    try:
        config = json.loads((here / "config.json").read_text(encoding="utf-8"))
        delta_mode = config["delta_mode"]
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.error(f"Could not read delta_mode from config.json: {error}")
    if delta_mode not in ("trailing", "minute"):
        parser.error('Set delta_mode in config.json to "trailing" or "minute".')
    display_seconds = config.get("display_seconds", 30)
    if type(display_seconds) is not int or not 1 <= display_seconds <= 60:
        parser.error("Set display_seconds in config.json to a whole number from 1 to 60.")

    dist = here / "dist"
    dist.mkdir(exist_ok=True)
    out = dist / "pak58_dir.vpk"

    modlock = os.environ.get("MODLOCK", "modlock")
    with TemporaryDirectory(prefix=".build-", dir=dist) as temporary_dir:
        temporary = Path(temporary_dir)
        src = shutil.copytree(here / "src", temporary / "src")
        script = src / "panorama/scripts/night_shift_soul_delta.js"
        hud = script.read_text(encoding="utf-8")
        settings = {
            'var deltaMode = "minute";': f"var deltaMode = {json.dumps(delta_mode)};",
            "var displaySeconds = 30;": f"var displaySeconds = {display_seconds};",
        }
        for marker, replacement in settings.items():
            if hud.count(marker) != 1:
                parser.error(f"Could not find the setting {marker} in the HUD script.")
            hud = hud.replace(marker, replacement)

        if args.match_id is not None:
            try:
                replay = load_replay_breakdown(args.match_id)
            except (OSError, KeyError, ValueError) as error:
                parser.error(f"Could not prepare match {args.match_id}: {error}")

            marker = "var replay = null;"
            if hud.count(marker) != 1:
                parser.error("Could not find the replay data placeholder in the HUD script.")
            payload = json.dumps(replay, separators=(",", ":"))
            hud = hud.replace(marker, f"var replay = {payload};")

        script.write_text(hud, encoding="utf-8")
        built = temporary / out.name
        subprocess.run([modlock, "panorama", "compile", str(src), "--addon", "nightshiftsouldelta", "-o", str(built)], check=True)
        subprocess.run([modlock, "vpk", "list", str(built)], check=True)
        built.replace(out)

    print("->", out)


if __name__ == "__main__":
    main()
