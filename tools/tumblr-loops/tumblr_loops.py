#!/usr/bin/env python3
"""Download every animated GIF/WebP from a Tumblr blog and convert it to a
Resolume-friendly clip (H.264/yuv420p MP4, or ProRes 4444 MOV when alpha exists).

Uses Tumblr's legacy public JSON API, which needs no API key:
    https://<blog>.tumblr.com/api/read/json?start=0&num=50

Examples:
    python tools/tumblr-loops/tumblr_loops.py --limit 10 --dry-run
    python tools/tumblr-loops/tumblr_loops.py --blog wisdomisaround
    python tools/tumblr-loops/tumblr_loops.py --start 2000 --limit 500

Requires: Pillow, ffmpeg (auto-detected on PATH or in CapCut installs).
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any

try:
    from PIL import Image, ImageSequence
except ImportError:
    sys.exit("Pillow is required: pip install pillow")


USER_AGENT = "Mozilla/5.0 (compatible; TumblrLoopFetcher/1.0)"
MEDIA_RE = re.compile(r"https?://[^'\"<>\s]+?\.(?:gif|gifv|webp)(?:\?[^'\"<>\s]*)?", re.I)
SIZE_TOKEN_RE = re.compile(r"(?:s(\d+)x(\d+)|_(\d{2,4}))", re.I)


def log(message: str) -> None:
    print(message, flush=True)


def find_ffmpeg(explicit: str | None) -> str:
    if explicit:
        if not Path(explicit).is_file():
            sys.exit(f"ffmpeg not found at {explicit}")
        return explicit
    found = shutil.which("ffmpeg")
    if found:
        return found
    pattern = os.path.expandvars(
        r"%LOCALAPPDATA%\CapCut\Apps\*\ffmpeg.exe"
    )
    matches = sorted(glob.glob(pattern))
    if matches:
        return matches[-1]
    sys.exit("ffmpeg not found: pass --ffmpeg PATH_TO_FFMPEG")


def fetch_json(blog: str, start: int, num: int, retries: int = 4) -> dict[str, Any]:
    url = f"https://{blog}.tumblr.com/api/read/json?start={start}&num={num}"
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=30) as response:
                raw = response.read().decode("utf-8", "replace")
            cleaned = re.sub(r"^\s*var\s+tumblr_api_read\s*=\s*", "", raw).rstrip().rstrip(";")
            return json.loads(cleaned)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            last_error = error
            time.sleep(2**attempt)
    raise RuntimeError(f"failed to fetch {url}: {last_error}")


def iter_posts(blog: str, start: int, limit: int, sleep: float):
    total: int | None = None
    offset = start
    fetched = 0
    while True:
        data = fetch_json(blog, offset, 50)
        if total is None:
            total = int(data.get("posts-total") or 0)
            log(f"[api] blog has {total} posts")
        posts = data.get("posts") or []
        if not posts:
            break
        for post in posts:
            yield post
            fetched += 1
            if limit and fetched >= limit:
                return
        offset += len(posts)
        if total and offset >= total:
            break
        time.sleep(sleep)


def media_key(url: str) -> str:
    """Group all size variants of the same source image together."""
    path = urllib.parse.urlparse(url).path
    parent, _, filename = path.rpartition("/")
    parts = [part for part in parent.split("/") if part]
    sized = [part for part in parts if re.fullmatch(r"s\d+x\d+(?:_c\d+)?", part, re.I)]
    # New-style Tumblr URLs store each size in its own path segment and give
    # every variant a different filename hash, so group on the parent alone.
    if sized:
        return "/".join(part for part in parts if part not in sized)
    name = re.sub(r"_\d{2,4}(?=\.[^.]+$)", "", filename)
    name = re.sub(r"\.[^.]+$", "", name)
    return f"{parent}/{name}"


def variant_score(url: str) -> int:
    """Estimate resolution from Tumblr's size token in the URL."""
    path = urllib.parse.urlparse(url).path
    best = 0
    for match in SIZE_TOKEN_RE.finditer(path):
        if match.group(1) and match.group(2):
            best = max(best, int(match.group(1)) * int(match.group(2)))
        elif match.group(3):
            size = int(match.group(3))
            best = max(best, size * size)
    # Legacy URLs without a size suffix are the original upload.
    if best == 0 and re.search(r"tumblr_[A-Za-z0-9]+\.(gif|gifv|webp)$", path, re.I):
        return 10**9
    return best


def usable(url: str) -> bool:
    return bool(re.search(r"\.(gif|gifv|webp)(?:\?|$)", url, re.I)) and "_75sq" not in url


def candidate_urls(post: dict[str, Any]) -> list[str]:
    found: list[str] = []
    for value in post.values():
        if isinstance(value, str):
            found.extend(MEDIA_RE.findall(value))
    for photo in post.get("photos") or []:
        if not isinstance(photo, dict):
            continue
        for key in ("photo-url-1280", "photo-url-500", "photo-url-400",
                    "photo-url-250", "photo-url-100", "photo-url-75"):
            value = photo.get(key)
            if isinstance(value, str):
                found.append(value)
        for size in photo.get("alt_sizes") or []:
            if isinstance(size, dict) and isinstance(size.get("url"), str):
                found.append(size["url"])
    cleaned = [url.replace("\\/", "/") for url in found]
    # Legacy URLs often accept a suffix-free variant that is the original upload.
    for url in list(cleaned):
        match = re.match(
            r"^(https?://[^/]+/[^/]+/tumblr_[A-Za-z0-9]+)_\d{2,4}(\.(?:gif|gifv|webp)(?:\?.*)?)$",
            url,
            re.I,
        )
        if match:
            cleaned.append(match.group(1) + match.group(2))
    return [url for url in cleaned if usable(url)]


def download(url: str, destination: Path) -> None:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=90) as response:
        data = response.read()
    destination.write_bytes(data)


def analyse(path: Path) -> tuple[int, int, int, bool, list[int]]:
    """Return (width, height, frame_count, has_alpha, delays_ms)."""
    with Image.open(path) as image:
        width, height = image.size
        delays: list[int] = []
        min_alpha = 255
        frames = 0
        for frame in ImageSequence.Iterator(image):
            frame.load()
            frames += 1
            delays.append(int(frame.info.get("duration") or 0))
            min_alpha = min(min_alpha, frame.convert("RGBA").getchannel("A").getextrema()[0])
    return width, height, frames, min_alpha < 255, delays


NVENC_MIN_DIMENSION = 160


def scale_for_nvenc(width: int, height: int) -> str | None:
    """NVENC needs both dimensions >= 160 and even. Small/odd GIFs are upscaled."""
    if width % 2 or height % 2 or min(width, height) < NVENC_MIN_DIMENSION:
        factor = max(NVENC_MIN_DIMENSION / width, NVENC_MIN_DIMENSION / height, 1.0)
        new_width = max(2, round(width * factor / 2) * 2)
        new_height = max(2, round(height * factor / 2) * 2)
        return f"scale={new_width}:{new_height}:flags=lanczos"
    return None


def encode(frames: list[bytes], fps: float, has_alpha: bool, output: Path, ffmpeg: str,
           cq: int, width: int = 0, height: int = 0) -> None:
    command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
               "-f", "image2pipe", "-framerate", f"{fps:.4f}", "-i", "pipe:0"]
    filter_graph = scale_for_nvenc(width, height)
    if filter_graph:
        command += ["-vf", filter_graph]
    if has_alpha:
        command += ["-c:v", "prores_ks", "-profile:v", "4444",
                    "-pix_fmt", "yuva444p10le", str(output.with_suffix(".mov"))]
    else:
        command += ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", str(cq),
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)]
    process = subprocess.Popen(command, stdin=subprocess.PIPE,
                               stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    assert process.stdin is not None
    try:
        for frame in frames:
            process.stdin.write(frame)
        process.stdin.close()
        stderr = process.communicate()[1].decode("utf-8", "replace")
    except BrokenPipeError:
        stderr = process.communicate()[1].decode("utf-8", "replace")
        raise RuntimeError(f"ffmpeg closed early: {stderr[:400]}")
    if process.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({process.returncode}): {stderr[:400]}")


def to_frames(path: Path, has_alpha: bool) -> list[bytes]:
    import io

    result: list[bytes] = []
    with Image.open(path) as image:
        for frame in ImageSequence.Iterator(image):
            converted = frame.convert("RGBA" if has_alpha else "RGB")
            buffer = io.BytesIO()
            converted.save(buffer, format="PNG")
            result.append(buffer.getvalue())
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--blog", default="wisdomisaround", help="Tumblr blog subdomain")
    parser.add_argument("--out", default=r"E:\Loops\Resolume", help="folder for finished clips")
    parser.add_argument("--originals", default=r"E:\Loops\Originals", help="folder for source GIFs")
    parser.add_argument("--no-originals", action="store_true", help="do not keep source GIFs")
    parser.add_argument("--start", type=int, default=0, help="post index to start from")
    parser.add_argument("--limit", type=int, default=0, help="stop after N posts (0 = all)")
    parser.add_argument("--sleep", type=float, default=0.4, help="seconds between API pages")
    parser.add_argument("--cq", type=int, default=18, help="H.264 quality (lower is better)")
    parser.add_argument("--ffmpeg", default=None, help="explicit ffmpeg path")
    parser.add_argument("--dry-run", action="store_true", help="list candidates without downloading")
    args = parser.parse_args()

    ffmpeg = find_ffmpeg(args.ffmpeg)
    out_dir = Path(args.out)
    original_dir = None if args.no_originals else Path(args.originals)
    out_dir.mkdir(parents=True, exist_ok=True)
    if original_dir:
        original_dir.mkdir(parents=True, exist_ok=True)

    manifest_path = out_dir / "tumblr-loops-manifest.json"
    manifest: dict[str, Any] = {}
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    seen: set[str] = set()
    temp_dir = Path(os.environ.get("TEMP", ".")) / "tumblr-loops-work"
    temp_dir.mkdir(parents=True, exist_ok=True)

    groups: dict[str, tuple[str, int, str]] = {}
    for post in iter_posts(args.blog, args.start, args.limit, args.sleep):
        for url in candidate_urls(post):
            key = media_key(url)
            score = variant_score(url)
            if key not in groups or score > groups[key][1]:
                groups[key] = (url, score, str(post.get("url", "")))

    log(f"[scan] {len(groups)} unique media items from posts {args.start}+")

    for index, (key, (url, _score, post_url)) in enumerate(sorted(groups.items()), 1):
        if key in manifest or key in seen:
            continue
        seen.add(key)
        stem = re.sub(r"[^A-Za-z0-9_.-]+", "_", key.rsplit("/", 1)[-1])[:100] or f"loop_{index:04d}"
        log(f"[{index}/{len(groups)}] {stem}  {url}")

        if args.dry_run:
            continue

        temp_file = temp_dir / f"{stem}.img"
        try:
            download(url, temp_file)
            width, height, frames, has_alpha, delays = analyse(temp_file)
            if frames < 2:
                log("  skip: not animated")
                temp_file.unlink(missing_ok=True)
                continue
            common = Counter(delays).most_common(1)[0][0]
            fps = round(1000 / common, 4) if common else 24.0
            extension = ".mov" if has_alpha else ".mp4"
            target = out_dir / f"{stem}{extension}"
            if target.exists():
                log(f"  already exists: {target.name}")
                temp_file.unlink(missing_ok=True)
                continue
            encode(to_frames(temp_file, has_alpha), fps, has_alpha, target, ffmpeg,
                   args.cq, width, height)
            if original_dir:
                shutil.copyfile(temp_file, original_dir / f"{stem}{Path(url).suffix or '.gif'}")
            manifest[key] = {
                "source": url, "post": post_url, "output": str(target),
                "width": width, "height": height, "frames": frames,
                "fps": fps, "duration_ms": sum(delays), "alpha": has_alpha,
                "upscaled_for_nvenc": scale_for_nvenc(width, height) is not None,
            }
            manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
            log(f"  ok: {width}x{height} {frames}f {fps:g}fps -> {target.name}")
        except Exception as error:  # keep going; one bad URL must not kill the run
            log(f"  ERROR: {type(error).__name__}: {error}")
        finally:
            temp_file.unlink(missing_ok=True)

    log(f"[done] {len(manifest)} clips in manifest: {manifest_path}")


if __name__ == "__main__":
    main()
