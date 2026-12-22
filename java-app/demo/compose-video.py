#!/usr/bin/env python3
"""Composes the recorded clip pairs (manifest.json from record-comparison.cjs) into a side-by-side MP4."""
import json
import subprocess
import sys
from pathlib import Path

out_dir = Path(sys.argv[1])
target = Path(sys.argv[2])
manifest = json.loads((out_dir / "manifest.json").read_text())
FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FONT_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
W, H, PAD, GAP, CAP = 1920, 1080, 40, 24, 908
TITLE_Y, LABEL_Y, CAP_Y = PAD, PAD + 24 + 16, PAD + 24 + 16 + 20 + 12
LEFT_X, RIGHT_X = PAD, PAD + CAP + GAP + (W - 2 * PAD - 2 * CAP - GAP)
LEFT_LABEL = "Originale: COBOL/CICS (mappe BMS + dati VSAM), batch su GnuCOBOL"
RIGHT_LABEL = "Nuova: Java 21, Spring Boot, MongoDB, React"


def duration(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                          "-of", "csv=p=0", p]).decode().strip())


def text_file(name, text):
    f = out_dir / f"{name}.txt"
    f.write_text(text, encoding="utf-8")
    return str(f)


def dt(file, x, y, size, color="0x000000", font=FONT):
    return f"drawtext=fontfile={font}:textfile={file}:x={x}:y={y}:fontsize={size}:fontcolor={color}"


def border(x, y):
    return f"drawbox=x={x - 1}:y={y - 1}:w={CAP + 2}:h={CAP + 2}:color=black@0.12:t=1"


ll, rl = text_file("label-left", LEFT_LABEL), text_file("label-right", RIGHT_LABEL)
parts = []

title = out_dir / "00-title.mp4"
t1 = text_file("title1", "CardDemo: originale vs modernizzata")
t2 = text_file("title2", "Sinistra: app originale COBOL/CICS/JCL/VSAM (schermate dalle mappe BMS, batch COBOL reali su GnuCOBOL)")
t3 = text_file("title3", "Destra: Java 21, Spring Boot 3, MongoDB e React sugli stessi dati di esempio (app/data/ASCII)")
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"color=white:s={W}x{H}:d=5:r=25", "-vf",
                ",".join([dt(t1, PAD, 420, 44, font=FONT_B), dt(t2, PAD, 500, 26, "0x666666"), dt(t3, PAD, 545, 26, "0x666666")]),
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", str(title)], check=True)
parts.append(title)

for seg in manifest:
    dl, dr = duration(seg["left"]), duration(seg["right"])
    d = max(dl, dr)
    cap = text_file(f"cap-{seg['name']}", seg["caption"])
    vf = (f"color=white:s={W}x{H}:r=25:d={d:.2f}[bg];"
          f"[0:v]fps=25,scale={CAP}:{CAP},tpad=stop_mode=clone:stop_duration={d - dl + 0.1:.2f}[l];"
          f"[1:v]fps=25,scale={CAP}:{CAP},tpad=stop_mode=clone:stop_duration={d - dr + 0.1:.2f}[r];"
          f"[bg][l]overlay={LEFT_X}:{CAP_Y}:shortest=1[a];[a][r]overlay={RIGHT_X}:{CAP_Y}:shortest=1,"
          + ",".join([border(LEFT_X, CAP_Y), border(RIGHT_X, CAP_Y),
                      dt(cap, PAD, TITLE_Y, 24, font=FONT_B), dt(ll, LEFT_X, LABEL_Y, 18),
                      dt(rl, RIGHT_X, LABEL_Y, 18)]))
    seg_out = out_dir / f"{seg['name']}.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", seg["left"], "-i", seg["right"], "-filter_complex", vf,
                    "-t", f"{d:.2f}", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-r", "25",
                    str(seg_out)], check=True)
    parts.append(seg_out)
    print(f"{seg['name']}: {d:.1f}s")

lst = out_dir / "concat.txt"
lst.write_text("".join(f"file '{p}'\n" for p in parts))
target.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy",
                "-movflags", "+faststart", str(target)], check=True)
print("wrote", target, f"{duration(str(target)):.1f}s")
