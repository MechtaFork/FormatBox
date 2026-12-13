# FormatBox

One converter for everything: video, audio, images, documents, archives and 3D. Squeeze a file to a set size in MB
or to a set number of pixels, stretch, shrink or crop, pick the quality with a slider and see the result before
saving. Works offline. One code base: a web version (everything stays in the browser) and a desktop version
(Electron) with the real ffmpeg, LibreOffice and pandoc for big files and better documents.

[![Status](https://img.shields.io/badge/release-0.1.0-brightgreen)](https://github.com/MechtaFork/FormatBox/releases/latest) [![CI](https://github.com/MechtaFork/FormatBox/actions/workflows/ci.yml/badge.svg)](https://github.com/MechtaFork/FormatBox/actions/workflows/ci.yml) [![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE) [![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript) [![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/) [![FFmpeg](https://img.shields.io/badge/FFmpeg-007808?logo=ffmpeg&logoColor=white)](https://ffmpeg.org/) [![WebAssembly](https://img.shields.io/badge/WebAssembly-654FF0?logo=webassembly&logoColor=white)](https://webassembly.org/) [![Website](https://img.shields.io/badge/website-GitHub_Pages-222?logo=github)](https://mechtafork.github.io/FormatBox/) [![Built with Claude Code](https://img.shields.io/badge/Built_with-Claude_Code-D97757?logo=claude&logoColor=white)](https://claude.com/claude-code)

Code, tests and docs are written by Claude (Anthropic) in Claude Code; ideas, testing and decisions - Alexey.

[Русская версия](README.ru.md)

<img src="docs/screenshots/menu-en.png" width="49%" alt="Start screen: a belt carries file cards into the FormatBox box, they come out in a new format"> <img src="docs/screenshots/help-en.png" width="49%" alt=""How to use" help: contents and sections on every feature">
<img src="docs/screenshots/video-en.png" width="49%" alt="A video in the queue with the settings panel: size in MB, pixels, resize, crop, part, rotation"> <img src="docs/screenshots/image-light-en.png" width="49%" alt="Light theme: a photo with the quality slider and the preview with the result size">
<img src="docs/screenshots/mesh-en.png" width="49%" alt="3D: torus preview with size, weight, filament length and cost"> <img src="docs/screenshots/audio-warm-en.png" width="49%" alt="Warm theme: WAV to 8 bit 22 kHz with the NES console sound and a 10-second preview">

## What it does

| Group | What |
|---|---|
| Video | Any common format to any other (MP4, WebM, MKV, MOV, AVI, GIF); **size up to N MB** (two-pass bitrate, retried until it fits); **pixels up to N**; resize by percent or to width and height (fit, fill and crop, stretch); crop edges; cut a part; rotate, mirror; remove audio; speed 0.25-4×; frame rate; join several videos; audio from video |
| Audio | MP3, WAV, FLAC, OGG, Opus, M4A, AIFF; **bit depth 8/16/24/32 float, 8-96 kHz, mono or stereo, dither** (none, TPDF, noise shaped); **console sound**: NES, Game Boy and 16-bit presets (lower rate and depth, square waves); **replay on a console**: melody, bass and drums turned into notes and played back with NES pulse, triangle and noise channels, 10-second preview |
| Images | PNG, JPG, WebP, AVIF, BMP, ICO (several sizes), TIFF and HEIC on input; **size up to N KB/MB**; pixels up to N; resize, crop, rotate, mirror; quality slider with a live preview and the result size; remove the background; text watermark (corner or tiled); remove EXIF and GPS without recompressing |
| Documents | PDF, DOCX, ODT, Markdown, HTML, TXT between each other with the built-in module; the desktop version uses LibreOffice and pandoc when they are installed (one button opens the LibreOffice download page) |
| Archives | ZIP, 7z, TAR, TAR.GZ: look inside, extract, pack, repack; RAR, XZ and BZ2 extract only (licences in [web/core/archive/LICENSES.md](web/core/archive/LICENSES.md)) |
| 3D | STL, OBJ, 3MF, PLY, GLB between each other; mesh repair (holes, normals, duplicates, extra shells, self-intersections with manifold-3d, watertight check); fewer polygons; mm, cm or inches; volume, weight, filament length and cost; preview picture; **lithophane** (flat, curved, cylinder night light), relief from a height map, picture outline to a solid (keychain, sign, cookie cutter, stencil), color layers by height with M600 filament changes in G-code, text to 3D |
| Main screen, look and help | Like converter sites: a big «Drop files here» area, a **«Convert [any file] to [format]»** line with our own format grid (search «jpeg», «music», «3d», tabs by kind), «Popular» pairs (MP4 → MP3, HEIC → JPG...), an empty converter that shows what it does by file kind. **Four equal modes** on the start screen - Converter, Video editor, Photo editor, Tools - each a card with its own picture and what it can do; a file dropped on a card opens in that mode; every mode has its own header (icon, name, what it does) and icons to switch modes. The empty video editor starts with the frame format (YouTube 16:9, TikTok/Reels/Shorts 9:16, square, feed post), the empty photo editor shows what each tab does. The live belt with the FormatBox box stays as a backdrop. In the queue every file shows [its format] → [format button], «Settings» open under the row (presets, preview, fields), «Convert all». Own lists, checkboxes and player instead of the system ones. **«How to use»** - 17 sections («?», F1), RU/EN |
| Video editor | A CapCut-like timeline: frame thumbnails and sound waves on clips, magnet, zoom, multi-select, keys (S, Del, Ctrl+Z/Y, Space, J/K/L), ripple delete; any number of tracks (picture in picture, audio, captions, stickers) with mute, hide, lock, volume, detach audio; clip duplicate, freeze frame, reverse, speed by number and curve, rotate, flip, crop, move and scale right in the preview, blend modes, chroma key; **keyframes** for position, scale, tilt, opacity and volume; colour (12 filters, 7 sliders, .cube LUT); text with templates, fonts, outline, shadow, background and 7 animations; **24 transitions**, effects (blur, glow, grain, vignette, pixelate, VHS, shake), stickers and shapes; sound: equalizer, voices, noise reduction, loudness normalisation, beat marks; frame 16:9, 9:16, 1:1, 4:5, 21:9 or custom with a blurred, colour or picture background; export MP4/WEBM/MOV/GIF/MP3/WAV/M4A up to 4K60 with cancel (desktop: native ffmpeg, 540p proxies for heavy video); autosave, recent projects, relink missing files. **Offline AI** (AI button): subtitles from speech with [whisper.cpp](https://github.com/ggml-org/whisper.cpp) in the desktop app (not bundled: choose `whisper-cli.exe` once; `ggml-*.bin` models from `~/.cache/whisper` or next to it), **split by scenes** (shot changes found frame by frame, also in the browser), **frame by person** (desktop: vertical 9:16, the camera follows the subject found by the u2netp network), cut pauses (by loudness, works in the browser too) and filler words, edit by text (cut a phrase from the transcript), SRT save and open On a large screen it fills the whole window like an editing program: **Media** panel with every opened file (import there, then +, double-click or drag onto a track at the drop point; filter by kind), preview, properties, tracks across the bottom, a draggable border between preview and tracks that is remembered. |
| Photo editor | One photo or a batch with the same recipe: crop with ratios (free, as the photo, 1:1, 4:5, 3:2, 4:3, 16:9, 9:16), straighten up to 45° without empty corners, rotate, flip; colour (the same 12 filters and 7 sliders as the video editor), a 3-point curve, .cube LUT; spot heal, sharpen, noise reduction, background blur and background removal: in the desktop app an **offline AI cut-out** with the U²-Net network (u2netp - fast, default; u2net - precise) through onnxruntime, in the browser and without the model - plain backgrounds by edge colour, vignette, grain; layers: text, stickers, shapes, brush strokes - drag, wheel to scale, order; compare with the original; unlimited undo; export JPG/PNG/WEBP with quality, a long-side size or ×2 upscale (desktop: **AI upscale** with Real-ESRGAN x4plus on the graphics card; otherwise smooth). The AI models are not bundled: they download once on first use from the official releases ([rembg](https://github.com/danielgatis/rembg/releases/tag/v0.0.0) - u2netp 4.4 MB, u2net 168 MB, Apache-2.0; [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0) - 43 MB, BSD-3-Clause) with progress and Cancel, size and SHA-256 are checked, a damaged or partial file is deleted; without internet the simple mode works. The canvas fills the window; view zoom (- / + / fit / 1:1, wheel around the cursor, Ctrl+0 / Ctrl+1) and pan with Space + drag. |
| Tools | Cards of special conversions: text to 3D, lithophane, keychain, sign, cookie cutter, stencil, remove background, watermark, join videos (in the editor), photo editor, subtitles from speech and 15 presets (Discord 10 MB, email 20 MB, for phone, NES sound...) |
| Everywhere | Queue with cancel, presets ("For phone", "Discord 10 MB", "Audio from video", "NES sound", "For the web", "ICO icon" and more), **10 themes** shared with Paint Pro and other MechtaFork programs (MechtaFork dark by default, Emerald glass, Sunset, Ocean, Cotton, Winter night with snow, OLED black, Amber terminal, Macintosh 84, Retro 95) picked from cards with a mini window in each theme's colors, Russian and English, narrow window |

Laws the code keeps: a result never overwrites an existing file and the source file is never changed; heavy work runs in
a Worker (web) or a separate process (desktop) and can be cancelled.

## How to run

Web version (needs Node.js 22+ only for the local server):

```bash
npm install
```

```bash
npm run serve
```

Then open http://127.0.0.1:8085/. The first video job loads ffmpeg.wasm (31 MB) once; after the first visit the page
works offline.

Desktop version:

```bash
npm start
```

It needs `ffmpeg` in PATH (or `FORMATBOX_FFMPEG`); LibreOffice and pandoc are optional.

Tests:

```bash
npm test
```

```bash
npm run cover && node tools/check-coverage.js
```

```bash
npm run test:web
```

```bash
xvfb-run -a npm run test:app
```

```bash
node tools/mutate.js
```

## Tests

- **Laws** on many random inputs with a fixed seed: the result is not larger than the set MB, has no more pixels than set,
  keeps the duration (±1 frame), never overwrites a name, never changes the source; a repaired mesh is watertight; an
  archive round trip is byte for byte; the WAV header has the chosen bit depth and rate, 8 bit has at most 256 levels;
  a replayed melody keeps the channel count, tempo and length within 2 % and the note pitches.
- **Branch coverage** (c8): core ≥ 90 %, all non-window code ≥ 80 %, checked in CI.
- **Mutants** (`tools/mutate.js`): every law catches its own deliberately broken copy of the code - 926 mutants (266 of them in the real window), each caught in the run of its stage; survivors were closed by stronger laws, and mutants that change nothing visible were replaced (last runs 12.12).
- **Video editor** (core without a window): the result length = sum of clips minus transition overlaps, a trim never leaves the clip, a split keeps the length, undo brings back exactly the previous project, a project saves and opens without loss; the ffmpeg plan has an input per clip and each transition exactly where its clip starts. Exporting two 3 s clips gives a 6 s MP4.
- **Offline AI**: the real whisper.cpp output is parsed into phrases and words in order inside their phrase; subtitle lines are at most 42 characters and 6 s and keep every word; SRT round trip; silence found by loudness sits where the pause is; cutting pieces shortens the edit exactly by them and every remaining moment shows the same frame; the speech moves with the cut and becomes "stale" when clips are moved by hand; the real whisper.cpp recognises the test speech in timeline time.
- **Scenes and frame by person**: a shot change is found on the first frame of the new shot, steady motion and a smooth fade are not cuts, scenes are at least 0.6 s, the border is refined by halving (a 3-shot test clip splits at 1.12 s and 2.12 s ± 0.06); the cover frame never shows empty edges at any subject place, the path is smoothed and speed-limited, a subject walking right moves the clip left with the real u2netp.
- **Background in video and stabilization**: a transparent copy of the clip part keeps its length and sound, the background is transparent and the subject solid with the real u2netp, a stopped job leaves nothing in the cache; in the finished video the main track shows through the removed background; two vidstab passes cut the shake of a shaky test clip below 40 %.
- **Photo AI**: the network input matches rembg (square 320, divided by the maximum, ImageNet mean and spread, channel order, no mirror); the mask is stretched min-max and keeps order; the real u2netp and u2net find a disc on a plain background with a sharp edge; ×4 -> ×2 is the exact 2x2 average; model download on a local server - progress grows to 1, a wrong SHA-256, a cut connection, extra bytes or an endless stream fail without leaving files and close the connection, cancel leaves nothing, a checked file that changed later is downloaded again, the archive unpacks only the needed files; in the real desktop window - first use downloads with progress, no internet / damaged file give a clear message and the simple cut still saves, Cancel works, AI ×2 gives exactly twice the size with the real Real-ESRGAN.
- **Photo editor**: a 90° turn and a flip are an exact pixel permutation (with a crop too), four turns give the same recipe, straighten never leaves empty corners and zooms the least, the crop keeps its ratio and bounds, the curve goes through its points and never falls, spot heal removes a spot and leaves everything outside the circle untouched, sharpen and noise reduction leave a flat image alone, colour equals the video editor colour, a recipe saves and opens without loss and fits a batch photo of another size.
- **Look**: dialogs and panels keep >= 20 px to their text, no system checkboxes, group frames or players, popups stay inside the page with 20 px, a file row does not break on a phone, editor ruler labels never crowd, light-theme fields are lighter than the panel, an open list is above everything (start screen and header), on a 380 px phone the file name is whole and the format line fits the card. Workspace: at 1280x720, 1440x900 and 1920x1080 no page scroll, tracks and their scroll bar in view, the frame keeps its ratio (16:9 and 9:16), the border stays within limits (preview >= 220 px, tracks >= 150 px) after a reload and a smaller window, track names stay level with their tracks when many tracks scroll; no duplicate ids on the page or keys in the label dictionaries.
- **Start screen and help**: the menu reads over the live belt (lightness spread in the frame +40 px around the card ≤ 0.07, 10 frames, 1920x1080 and 360x640, two themes, a control of the measurement), the belt stays below the menu; the help names every format, preset and every panel field (a new field without help is red); list chevrons have air, number fields have no system spinner.
- **Window** (Playwright): the web version in headless Chromium and the desktop version in an invisible Electron window:
  real conversions, cancel, 10 themes with a readability check of every visible label in every mode, a 380 px window, 20 runs without memory growth.

## Planned

- Photo to 3D model with a neural network (TripoSR) - desktop only.
- Photogrammetry (COLMAP) - desktop only.
- "GPU acceleration" button for video (NVENC, QSV, VideoToolbox).
- A neural network that splits music into stems for "replay on a console" (the code already takes stems from any separator).

## Libraries

ffmpeg.wasm (MIT; the ffmpeg core is GPL-2.0-or-later), fflate (MIT), earcut (ISC), manifold-3d (Apache-2.0),
7z-wasm (LGPL-2.1 with the unRAR restriction), pdf.js (Apache-2.0), pdf-lib and fontkit (MIT), heic2any (MIT),
DejaVu Sans font (Bitstream Vera licence, [web/fonts/LICENSE-DejaVu.txt](web/fonts/LICENSE-DejaVu.txt)). The five
themes come from Paint Pro; `coi-sw.js` is the same file as in the Compiler project.

## License

MIT, see [LICENSE](LICENSE).
