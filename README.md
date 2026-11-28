# Visual Gallery

A code-generated visual gallery built with **Node.js + Three.js**. One browser window is a control UI (gallery, knobs, crossfade), another is a fullscreen output window that feeds **Resolume** through OBS/NDI. No video files — everything is drawn live from GLSL shaders.

```
Control UI (browser) ──WebSocket──> Node ──WebSocket──> Output window (Three.js)
                                     │
                                     └──OSC──> Resolume  /  OSC──> Node
Output window ──> OBS Browser Source ──> obs-ndi ──> Resolume NDI input
```

## Quick start

Requires Node 20+ (tested on Node 24).

```bash
npm install
npm run dev
```

Open:

- **Control UI:** http://localhost:5173/control.html
- **Output window:** http://localhost:5173/output.html

Production mode (Node serves the built files on port 3000):

```bash
npm run build
npm start
# http://localhost:3000/control.html
```

On Windows you can launch a clean borderless output window with:

```bat
scripts\open-output.bat http://localhost:5173/output.html
```

Press **H** on the output window to show a temporary name/FPS overlay (it is hidden by default so OBS never records it).

## Getting it into Resolume

1. Install [OBS](https://obsproject.com/) and the [obs-ndi](https://github.com/Distrotech/obs-ndi) plugin.
2. In OBS: **Sources → + → Browser**. URL = the output page, width `1920`, height `1080`. Disable "Control audio via OBS" if you don't need the audio.
3. **Tools → NDI Output Settings → enable Main Output**.
4. In Resolume Arena: add an **NDI input** source and select the OBS machine.
5. Optionally enable **Spout output** in OBS instead of NDI if you are on Windows and want lower latency — Resolume also has native Spout input.

For local preview you can skip OBS and just open `output.html` in a second browser window.

## Resolume OSC control

The Node server listens on `0.0.0.0:7001` and sends to `127.0.0.1:7000` (Resolume's defaults).

Node → Resolume:

| Address | Args |
| --- | --- |
| `/visual` | index (0-based) |
| `/visual/name` | name string |
| `/fade` | seconds |
| `/param/<visualId>/<key>` | value |
| `/blackout` | 0 or 1 |

Resolume → Node (send these from Resolume's OSC output):

| Address | Args |
| --- | --- |
| `/visual` | index or name |
| `/next`, `/prev`, `/reset` | — |
| `/fade` | seconds |
| `/blackout` | 0 or 1 |
| `/param` | `active` or visual id, key, value |

Set `OSC_ECHO=0` if you don't want the Node server re-broadcasting OSC it receives.

## Control UI shortcuts

| Key | Action |
| --- | --- |
| `1`–`9` | select visual |
| `→` / `Space` | next visual |
| `←` | previous visual |
| `B` | toggle blackout |
| `H` (output window) | show/hide debug label |

The **Enable mic** button adds audio reactivity to every shader through the shared `uAudio` uniform.

## Adding a visual

1. Create `src/visuals/myvisual.frag`. Start with `#include <common>` — that injects `vUv`, `uTime`, `uResolution`, `uAudio`, `hash21()` and `noise()`. Declare your own `uniform float uSomething;` for each knob.
2. Add an entry to `VISUALS` in `src/shared/catalog.ts` with its `id`, `name`, `description`, CSS `swatch`, and param definitions. Param `key` names must match the GLSL uniform names.
3. Import the raw shader in `src/client/output/renderer.ts` and add it to the `FRAGMENTS` map.

The gallery card is generated automatically from the catalog. ShaderToy shaders port easily: replace `iTime` with `uTime`, `iResolution` with `uResolution`, and put their body in `main()`.

## Fetching loops from Tumblr

`tools/tumblr-loops/` contains a Python tool that downloads every animated GIF/WebP
from a Tumblr blog, selects the highest-resolution variant available, and converts
it to a Resolume-ready MP4 (or ProRes 4444 MOV when the source has alpha). See
[its README](tools/tumblr-loops/README.md).

## HTTP API

- `GET /api/state` — current state and visual catalog
- `POST /api/action` — send an action, e.g. `{"type":"select","index":2}`

## Configuration

| Env var | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Node server port (production) |
| `OSC_IN_PORT` | `7001` | OSC listen port |
| `OSC_OUT_HOST` | `127.0.0.1` | Resolume host |
| `OSC_OUT_PORT` | `7000` | Resolume OSC input port |
| `OSC_ECHO` | on | set to `0` to stop echoing inbound OSC |

## Performance notes

- Pixel ratio is forced to `1` so `1920×1080` really is 1920×1080.
- All shaders render into framebuffer targets; a composite pass performs the crossfade and blackout.
- `?w=1280&h=720` on the output URL forces a fixed render size — useful for testing and for matching an OBS source size.
- Keep an eye on FPS with the `H` overlay; reduce heavy loop counts (e.g. `lissajous`) on weaker GPUs.
