"""Render the profile animation from the same model the browser demo runs."""

import json
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
SAMPLE = (
    "import {monteCarlo} from './docs/models.js'; "
    "console.log(JSON.stringify(monteCarlo({seed:41,count:200,vol:.25}).lines.slice(0,12)));"
)


def main():
    paths = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", SAMPLE], cwd=ROOT, text=True
    ))
    ys = [value for path in paths for value in path]
    low, high = min(ys) - 5, max(ys) + 5
    left, top, right, bottom = 54, 51, 654, 201
    height, width = 242, 678
    palette = ["#68dcc2", "#83cbf2", "#5381ae", "#4ba698"]
    frames = []
    for step in range(0, len(paths[0]), 2):
        image = Image.new("RGB", (width, height), "#101f31")
        pen = ImageDraw.Draw(image)
        pen.text((20, 15), "MONTE CARLO / SIMULATED PRICE PATHS", fill="#edf6fa", font_size=16)
        for index in range(5):
            y = top + index * (bottom - top) / 4
            pen.line((left, y, right, y), fill="#30495d", width=1)
            label = str(round(high - index * (high - low) / 4))
            pen.text((44, y), label, fill="#a1bbca", anchor="rm", font_size=11)
        pen.text((left, 217), "0", fill="#a1bbca", font_size=12)
        pen.text((right, 217), "1 year", fill="#a1bbca", anchor="rt", font_size=12)
        for index, path in enumerate(paths):
            coords = [
                (left + i / (len(path) - 1) * (right - left),
                 bottom - (value - low) / (high - low) * (bottom - top))
                for i, value in enumerate(path[:step + 1])
            ]
            if len(coords) > 1:
                pen.line(coords, fill=palette[index % len(palette)], width=2)
        frames.append(image)
    target = ROOT / "assets" / "monte-carlo-preview.gif"
    frames[0].save(target, save_all=True, append_images=frames[1:],
                   duration=[80] * (len(frames) - 1) + [1700], loop=0, optimize=True)
    print(target)


if __name__ == "__main__":
    main()
