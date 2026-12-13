# Changelog

## 0.1.0 - 2026-12-13

First public version: converter, video editor and photo editor in one program. Work continues in the next versions.

- 13.12 (П-705, round 2 - "a real video and photo editor"): on a large screen (from 1000 x 600) both editors fill the
  whole window like editing programs - no page scroll; video editor: Media on the left (every opened file as a tile,
  Import puts files only there; + / double-click / Enter / drag to the timeline, onto Overlay or audio at the drop point;
  filter by kind; a check mark on files already used), preview, properties, tracks across the bottom; the border between
  preview and tracks drags, moves with the arrow keys and is remembered; many tracks scroll inside with their names.
  Photo editor: view zoom (- / + / percent to fit / 1:1, wheel around the cursor, Ctrl+0, Ctrl+1) and pan with Space +
  drag or the middle button. Fixed: the new border took the id and tooltip key of the Cut button - laws now forbid
  duplicate ids on the page and duplicate keys in the label dictionaries.
- 13.12 (П-705, Alexey's notes of 12.12): the 10 Paint themes instead of the old five (one source - Paint
  `tools/themes/export.mjs formatbox`; MechtaFork dark by default; an old saved theme moves to the closest new one);
  theme picker as cards with a mini FormatBox window in each theme's colors, keyboard arrows, "Theme effects" switch
  (snow, frost and scanlines never cover the preview, tracks or canvas); retro themes get real windows (Retro 95,
  Macintosh 84). Start screen: four equal modes with pictures and features, a file dropped on a card opens in that
  mode; each mode has its own header and a mode switch. Empty video editor: frame format cards and main actions;
  empty photo editor: what each tab does. Video editor: own track scroll bar under the timeline (drag to scroll, drag
  the ends to zoom, click to jump). List chevrons 14 px from the edge.
- 12.12 (П-695): video editor - "Split by scenes", "Frame by person (AI)" 16:9 -> 9:16 (desktop), "Stabilize"
  (desktop: two vidstab passes; browser: deshake), "Remove background (AI)" for an overlay clip (desktop: u2netp frame
  by frame into a transparent WebM copy, the main track shows through).
- 12.12 (П-596, Alexey's "download it" to В-22): photo editor offline AI in the desktop app - background cut-out with
  U²-Net (u2netp fast by default, u2net precise; onnxruntime-node) and AI ×2 upscale (Real-ESRGAN x4plus,
  realesrgan-ncnn-vulkan); the models download on first use from the official releases with progress and Cancel,
  size and SHA-256 checked, nothing left behind on a failure; without internet - a clear message and the simple cut.
- 12.12 (П-677): converter queue is a visible panel aligned with the drop area; header at 761-1040 px puts the tabs
  on their own row (language and "?" no longer fall to a second row), phone tabs 2x2; crop and trim numbers in a row.
- 12.12 (П-596): offline AI in the video editor - subtitles from speech with whisper.cpp in the desktop app (path setting,
  clear message when it is missing), cut pauses by loudness (also in the browser) and filler words, edit by text
  (cut a phrase from the transcript), SRT save and open; the speech moves with cuts and shows when it is stale.
- 12.12 (П-596): photo editor - crop with ratios, straighten, rotate, flip, colour, curve, LUT, spot heal, sharpen,
  noise reduction, background blur and removal (plain backgrounds), vignette, grain, text/sticker/shape/brush layers,
  compare, unlimited undo, JPG/PNG/WEBP export with quality, size and ×2 upscale, a batch with the same recipe.
- 12.12 (П-677): empty converter shows what it does by file kind with formats and popular pairs; Tools got the photo
  editor and subtitles cards, six 3D cards in two rows of three; the "no limit" hint in "Up to, MB" is whole.
- 12.12: fixed - a cancelled proxy copy left a .part file and two requests for the same video wrote it twice; the photo
  open toast showed the raw key "err.unsupported".

- Web version (browser, offline after the first visit) and desktop version (Electron) from one code base.
- Start screen (18.11): a live belt carries file cards into the FormatBox box, they come out in a new format; "Start",
  "Add files", drop onto the screen, theme and language; the logo returns to it.
- 18.11 night - new look like converter sites (Alexey: "the menu should be like conversion sites, now it is a jumble,
  the drop-downs look bad"): main screen with a big drop area, "Convert [from] to [format]" with our own format grid
  and search, "Popular" pairs, three roads (Converter, Video editor, Tools); queue with a format button per file and
  settings opening under the row; our own lists, checkboxes, sliders and preview player; dialogs and panels with
  >= 20 px padding (the "Text to 3D" labels touched the edge); useful default target (MP4 -> MP3, not MP4 -> MP4);
  fixed: after a conversion the file settings disappeared.
- Video editor v1: video/audio/text tracks, join, reorder, trim, split, speed, fade/slide transitions, music with
  volume and fades, captions, 16:9 / 9:16 / 1:1, undo/redo, project file, MP4 export (ffmpeg.wasm).
- Tools page: cards for text to 3D, lithophane, keychain, sign, cookie cutter, stencil, background removal,
  watermark, join videos and 15 presets.
- "How to use" help: 15 sections, RU/EN, from the main screen, the "?" button and F1.
- List chevrons with air (14 px from the edge), number fields without the system spinner.
- Video: any format to any, size up to N MB (two passes and retries), pixels up to N, resize, crop, part, rotate,
  mirror, mute, speed, frame rate, join, audio from video.
- Audio: bit depth 8/16/24/32 float, 8-96 kHz, mono/stereo, dither; console sound (NES, Game Boy, 16 bit);
  replay on a console (melody, bass, drums -> notes -> NES channels) with a 10-second preview.
- Images: PNG, JPG, WebP, AVIF, BMP, ICO, TIFF and HEIC input; size up to N bytes; quality slider with preview;
  background removal; watermark; EXIF removal without recompression.
- Documents: PDF, DOCX, ODT, MD, HTML, TXT built in; LibreOffice and pandoc on the desktop.
- Archives: ZIP, 7z, TAR, TAR.GZ pack and unpack; RAR, XZ, BZ2 unpack.
- 3D: STL, OBJ, 3MF, PLY, GLB; repair, decimation, units, weight and cost, preview; lithophane, relief, silhouette
  (keychain, sign, cookie cutter, stencil), color layers with M600, text to 3D.
- Queue with cancel, presets, 10 themes, Russian and English, narrow window, desktop window remembers its size.
- Tests: laws with seeds, branch coverage gate, mutants, Playwright for the web and Electron.
