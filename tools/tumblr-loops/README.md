# Tumblr loop fetcher

Downloads every animated GIF/WebP from a Tumblr blog and converts each one into a
Resolume-ready clip. Uses Tumblr's public legacy JSON API, so it does **not** need
an API key and does not scrape the challenge-protected `/archive` HTML page.

## Why some GIFs look low resolution

Tumblr media URLs contain a size variant:

```
.../tumblr_ncruwtCNS01slsxfzo1_250.gifv   <- 250 px downscale
.../tumblr_ncruwtCNS01slsxfzo1.gif        <- original upload (500 px)
```

Newer posts encode the size as a path segment, e.g. `.../s75x75_c1/...gif` or
`.../s640x960/...gif`. If you download the URL shown in the browser or the `_250`
variant, you get a thumbnail. This tool collects **all** variants of each image,
picks the largest one (and also tries the suffix-free original), then verifies
the real pixel dimensions before converting.

Some files are genuinely small because that is how large the artist uploaded them.

## Requirements

- Python 3 with Pillow (`pip install pillow`)
- ffmpeg on `PATH`, or in a CapCut install (auto-detected), or pass `--ffmpeg`

## Usage

```bash
# Preview what would be downloaded (no files written)
python tools/tumblr-loops/tumblr_loops.py --limit 50 --dry-run

# Convert the first 50 posts
python tools/tumblr-loops/tumblr_loops.py --limit 50

# Full archive (6812 posts at the time of writing)
python tools/tumblr-loops/tumblr_loops.py

# Resume / process a later slice
python tools/tumblr-loops/tumblr_loops.py --start 2000 --limit 500
```

Options:

| Flag | Default | Meaning |
| --- | --- | --- |
| `--blog` | `wisdomisaround` | blog subdomain |
| `--out` | `E:\Loops\Resolume` | finished clips |
| `--originals` | `E:\Loops\Originals` | source GIFs |
| `--no-originals` | off | skip saving GIFs |
| `--start` / `--limit` | `0` / all | post slice |
| `--sleep` | `0.4` | seconds between API pages |
| `--cq` | `18` | H.264 quality (lower = better) |
| `--ffmpeg` | auto | explicit ffmpeg path |
| `--dry-run` | off | list candidates only |

## Output

- **H.264 MP4, yuv420p** for normal loops.
- **ProRes 4444 MOV** automatically for sources with real transparency.
- Native frame rate and duration preserved from the GIF's frame delays.
- Very narrow GIFs (under 160px on one side) are upscaled automatically because
  NVENC refuses to encode them; the manifest marks these with
  `upscaled_for_nvenc: true`.
- `E:\Loops\Resolume\tumblr-loops-manifest.json` records every source URL, post URL,
  dimensions, frame count and output path. Re-running skips anything already in
  the manifest, so interrupted runs resume safely.

A full archive run can produce a lot of data (roughly 1 in 7 posts here is an
animated GIF), so use `--limit` first to gauge size and speed.
