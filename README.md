# Tokyo's underground temple: 52.5 s vertical short (1440x2560, 60 fps)

## Render on GitHub
1. Put everything in this folder in the root of a repository (include `.github/workflows/render.yml`).
2. Actions tab -> "Render Tokyo flood short" -> Run workflow.
3. When it finishes, download the artifact `tokyo-flood-short-2k60`.

Public repos get free runner minutes; private repos use your monthly allowance.

## Render on your own PC
Needs Node 20+ and ffmpeg.
    npm install && npx playwright install chromium
    node render.mjs            # add --gpu to use your graphics card
    node render.mjs --stills 3,20.9,33.3

## Files
- scene/story.js  shots and cameras    - scene/sets.js  3D world
- scene/chars.js  cartoon cast         - scene/engine.js  renderer (WebGL2: ink, lens blur, grade)
- audio/make_audio.py  score + effects -> audio/mix.wav (already built)
- timing.json  storyboard -> narration time map (also copied in story.js)

## Notes
- Style follows the cartoon-3d-short skill (ink outlines, bean-head cards, lens blur, march score, no captions).
  It uses its own small WebGL2 renderer instead of Remotion/three.js.
- The supplied SRT drifts up to ~4 s from the recording, so timing follows the pauses in the audio.
- Facts: 59 pillars (18 m, ~500 t), 6.3 km tunnel, 200 m3/s. Source: MLIT Edogawa River Office, Ebara.
  The facility is in Kasukabe, Saitama, just outside Tokyo.
