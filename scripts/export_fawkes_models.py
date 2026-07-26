#!/usr/bin/env python
"""Export Fawkes Keras extractors to TF.js format for browser use.

Usage:
    uv run python scripts/export_fawkes_models.py
"""

import argparse
import json
import os
import sys
import types
from pathlib import Path

if "pkg_resources" not in sys.modules:
    def _parse_version(v):
        return tuple(int(x) for x in v.split("."))

    _pr = types.ModuleType("pkg_resources")
    _pr.parse_version = _parse_version
    sys.modules["pkg_resources"] = _pr

PROJECT_ROOT = Path(__file__).resolve().parent.parent
STATIC_MODELS = PROJECT_ROOT / "static" / "models"
TFJS_DIR = STATIC_MODELS / "tfjs"
CONFIG_PATH = STATIC_MODELS / "fawkes-config.json"

EXTRACTORS = ["extractor_0", "extractor_2"]
INPUT_SHAPE = (1, 112, 112, 3)


def load_fawkes_model(name):
    """Load a Fawkes Keras model, downloading weights if needed."""
    import tf_keras

    print(f"  Loading {name}...")

    model_dir = STATIC_MODELS / "h5"
    model_dir.mkdir(parents=True, exist_ok=True)
    model_file = model_dir / f"{name}.h5"

    if not model_file.exists():
        import urllib.request

        hash_map = {
            "extractor_2": "ce703d481db2b83513bbdafa27434703",
            "extractor_0": "94854151fd9077997d69ceda107f9c6b",
        }
        url = f"http://mirror.cs.uchicago.edu/fawkes/files/{name}.h5"
        print(f"  Downloading {url}...")
        urllib.request.urlretrieve(url, model_file)

        import hashlib

        h = hashlib.md5(model_file.read_bytes()).hexdigest()
        expected = hash_map[name]
        if h != expected:
            model_file.unlink()
            raise RuntimeError(f"MD5 mismatch for {name}: got {h}, expected {expected}")

    model = tf_keras.models.load_model(str(model_file), compile=False)
    return model


def export_tfjs(model, name):
    """Export Keras model to TF.js format with float16 quantization."""
    import sys
    import types

    if "tensorflow_decision_forests" not in sys.modules:
        _m = types.ModuleType("tensorflow_decision_forests")
        _m.keras = types.ModuleType("tensorflow_decision_forests.keras")
        sys.modules["tensorflow_decision_forests"] = _m
        sys.modules["tensorflow_decision_forests.keras"] = _m.keras

    import tensorflowjs as tfjs

    output_dir = TFJS_DIR / name
    print(f"  Exporting {name} to TF.js (float16 quantized)...")
    tfjs.converters.save_keras_model(
        model, str(output_dir),
        quantization_dtype_map={"float16": True},
    )
    print(f"  -> {output_dir}/")
    return output_dir


def strip_regularizers(output_dir):
    """Remove non-null regularizer configs from model.json.

    TF.js chokes when deserializing custom L2 regularizer descriptors
    (``n.versions is undefined``).  Regularizers are training-only and
    have no effect during ``model.predict()``, so nulling them out is safe.
    """
    model_json_path = output_dir / "model.json"
    with open(model_json_path) as f:
        model = json.load(f)

    REGULARIZER_KEYS = (
        "kernel_regularizer",
        "bias_regularizer",
        "activity_regularizer",
        "beta_regularizer",
        "gamma_regularizer",
    )

    def _walk(obj):
        if isinstance(obj, dict):
            for key in REGULARIZER_KEYS:
                if key in obj and obj[key] is not None:
                    print(f"    Stripping {key} from layer '{obj.get('name', '?')}'")
                    obj[key] = None
            for v in obj.values():
                _walk(v)
        elif isinstance(obj, list):
            for v in obj:
                _walk(v)

    _walk(model)

    with open(model_json_path, "w") as f:
        json.dump(model, f, separators=(",", ":"))


def write_config():
    """Write fawkes-config.json with mode presets."""
    config = {
        "low": {
            "th": 0.004,
            "maxStep": 40,
            "lr": 25,
            "extractors": ["extractor_2"],
        },
        "mid": {
            "th": 0.012,
            "maxStep": 75,
            "lr": 20,
            "extractors": ["extractor_0", "extractor_2"],
        },
        "high": {
            "th": 0.017,
            "maxStep": 150,
            "lr": 15,
            "extractors": ["extractor_0", "extractor_2"],
        },
    }
    with open(CONFIG_PATH, "w") as f:
        json.dump(config, f, indent=2)
    print(f"  -> {CONFIG_PATH}")
    return config


def main():
    parser = argparse.ArgumentParser(description="Export Fawkes models for browser use")
    args = parser.parse_args()

    STATIC_MODELS.mkdir(parents=True, exist_ok=True)
    TFJS_DIR.mkdir(parents=True, exist_ok=True)

    print("=== Exporting Fawkes models ===\n")

    for name in EXTRACTORS:
        model = load_fawkes_model(name)
        output_dir = export_tfjs(model, name)
        strip_regularizers(output_dir)
        print()

    print("Writing config...")
    write_config()

    print("\nDone! Model assets written to static/models/")


if __name__ == "__main__":
    main()
