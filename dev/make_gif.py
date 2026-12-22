#!/usr/bin/env python3
"""Turns dev/shots/film-*.jpg into docs/zoom.gif (needs ffmpeg)."""
import subprocess
from pathlib import Path
root = Path(__file__).resolve().parent.parent
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "11", "-i", str(root / "dev/shots/film-%03d.jpg"), "-vf",
    "scale=460:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle", str(root / "docs/zoom.gif")], check=True)
print(round((root / "docs/zoom.gif").stat().st_size / 1e6, 1), "MB")
