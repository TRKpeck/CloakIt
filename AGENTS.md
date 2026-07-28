# AGENTS.md

## Project Overview

**CloakIt** — a fully client-side browser tool for image privacy. Django backend serves a single-page app; all processing runs in the browser. Two features:

1. **Metadata Remover** — strips EXIF by re-serializing images through canvas (the dedicated piexif Web Worker is currently disabled/commented out).
2. **Image Cloaker** — applies Fawkes adversarial perturbations to detected faces, making images resistant to facial recognition. Three protection levels: low (40 steps, 1 extractor), mid (75 steps, 2 extractors), high (150 steps, 2 extractors). All ML runs client-side via TensorFlow.js and MediaPipe — no images leave the device.

## Build & Run

- `uv sync --group dev` — install all dependencies including dev group
- `uv run python scripts/export_fawkes_models.py` — re-export Fawkes models to TF.js
- `uv run python manage.py runserver` — start dev server

## Project Structure

```
core/                    Django project config (settings, urls, wsgi) — no custom apps
scripts/                 Model export and validation scripts
  export_fawkes_models.py   Converts Keras .h5 → TF.js with float16 quantization
  check_quant.py            Validates quantization of exported models
  check_layers.py           Lists layer class names in exported models
  find_norm.py              Finds Normalization layer config
  find_l2.py                Finds L2 regularizer config
static/js/
  app.js                   Main UI controller (drag-drop, tabs, batch processing, progress)
  exif-worker.js           EXIF removal Web Worker (currently commented out / inactive)
  fawkes/
    cloaker.js             Orchestrator — loads config/models, runs pipeline per face.
                           Registers custom TF.js layers: Normalization, Rescaling, L2.
    face-detector.js       MediaPipe BlazeFace (0.95 confidence, MAX_FACES=5). Loaded via
                         vision_bundle.js IIFE in base.html; uses `Vision.*` globals.
    optimizer.js           Adadelta adversarial loop in arctanh space (SSIM + feature loss)
    merge.js               Resizes delta from 112×112 → face bbox via bilinear interp, adds to original
    preprocess.js          Crop/resize/arctanh/CHW↔HWC conversions
static/models/
  fawkes-config.json       Mode presets (threshold, steps, lr, extractors)
  tfjs/extractor_0/        TF.js layers-model (EfficientNet+ArcFace, has Rescaling layer)
  tfjs/extractor_2/        TF.js layers-model (MobileFaceNet, no Rescaling)
templates/
  base.html                CDN deps: TF.js 4.22, MediaPipe vision IIFE, Tailwind
  app.html                 Single-page UI with cloaker settings panel
  service-worker.js        PWA offline cache (cache-first for model weights)
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Django 6+, Python 3.13, `uv` package manager |
| ML (browser) | TensorFlow.js 4.22 (CDN), MediaPipe BlazeFace |
| Build deps | `tensorflowjs`, `tf2onnx`, `setuptools` (for `pkg_resources` mock) |
| Frontend | Vanilla JS (no modules — classic `<script>` tags, globals on `window`) |

## Key Architecture Decisions

- **No custom Django apps** — Django is purely a static file server and template engine.
- **Fawkes JS modules attach to `window.*` globals** — `app.js` is not an ES module; it calls `FawkesCloaker.cloakImage()`, `FaceDetector.detect()`, etc.
- **`PREPROCESS = 'raw'`** in Fawkes — `input_space_process` and `reverse_preprocess` are no-ops.
- **Export script bypasses fawkes import** — downloads `.h5` weights directly via `urllib.request.urlretrieve`, mocks `pkg_resources` and `tensorflow_decision_forests`.
- **TF.js model format is `"layers-model"`** — must use `tf.loadLayersModel()`, not `tf.loadGraphModel()`.
- **Float16 quantization** uses `save_keras_model(model, dir, quantization_dtype_map={"float16": True})` — produces per-weight `quantization: {dtype: "float16"}` in model.json.
- **Custom TF.js layers** registered in `cloaker.js`:
  - `Normalization` — batch norm with cached mean/variance arrays (data read once, then JS arrays used to avoid disposed-variable errors).
  - `Rescaling` — scale+offset (model.json contains this layer inside nested Functional submodel).
  - `L2` — wraps `tf.regularizers.l2()`.
- **`tf.norm` args**: `tf.norm(x, 2, 2, 1, true)` — ord=2, p=2, axis=1, keepDims=true. Loader functions must NOT use `tf.tidy()` — it disposes intermediate tensors that `tf.variableGrads()` needs for backpropagation. The outer `tf.tidy()` in `computeCloak` handles cleanup.
- **`tf.variableGrads()`** returns `{grads: NamedTensorMap, value: Scalar}`, NOT an array.
- **`tf.image.ssim` not available** in TF.js 4.22 CDN — custom `ssim()` implemented using basic ops.
- **Optimization loop**: wrapped in single `tf.tidy` per step for auto-dispose; yields to main thread every 5 steps via `await tf.nextFrame()`.
- **Merge strategy**: computes delta (cloaked − original) at 112×112 using the exact `faceChw` the optimizer received (no re-extraction mismatch), resizes via bilinear interpolation, adds directly to original pixels.
- **`resizeChw`** uses pure bilinear interpolation on Float32Array (no canvas) — avoids sRGB gamma errors and Uint8ClampedArray clamping.
- **MediaPipe BlazeFace**: `minDetectionConfidence: 0.95`, `minSuppressionThreshold: 0.3`, `MAX_FACES: 5`.

## Face Cloaking Pipeline (browser-side)

1. **Detect** — MediaPipe BlazeFace → face bounding boxes
2. **Crop** — `cropFace()` → gray-padded square → resize to 112×112
3. **Preprocess** — `preprocessArctanh()` → tanh-compressed space
4. **Optimize** — iterative gradient ascent maximizing feature distance between cloaked and original embeddings, constrained by SSIM threshold and ±15px clip
5. **Merge** — delta = cloaked − original at 112×112 → bilinear resize to face bbox → add to original canvas pixels

## Fawkes Config Presets

| Mode | Threshold | Steps | LR | Extractors |
|------|-----------|-------|----|------------|
| low | 0.004 | 40 | 25 | extractor_2 |
| mid | 0.012 | 75 | 20 | extractor_0, extractor_2 |
| high | 0.017 | 150 | 15 | extractor_0, extractor_2 |

## Notes

- No test suite exists.
- `exif-worker.js` is entirely commented out; metadata removal works via canvas re-serialization.
- `onnxruntime-web` is loaded in `base.html` but unused.
- `main.py` at root is a stub (`print("Hello from photo-protector!")`).
- `.gitignore` excludes `fawkes/` (upstream source), `tfjs-source/` (TF.js v4.22.0 source cloned for debugging), and `static/models/*` (exported weights).
- `versions.producer` access in TF.js source exists only in `graph_model.ts:212` (graph model path); we use `loadLayersModel()` so it is not relevant to our error.
- Service worker bumps: when editing JS modules, bump `CACHE_NAME` in `service-worker.js` and instruct hard-refresh.
