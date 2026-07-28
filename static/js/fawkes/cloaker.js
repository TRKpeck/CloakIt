const FawkesCloaker = (() => {
    let config = null;
    let modelLoaders = {};

    class Normalization extends tf.layers.Layer {
        static className = "Normalization";

        constructor(args) {
            super(args);
            this.axis = args.axis || [3];
        }

        build(inputShape) {
            const depth = inputShape[inputShape.length - 1];
            this.mean = this.addWeight("mean", [depth], "float32", tf.initializers.zeros(), null, false);
            this.variance = this.addWeight("variance", [depth], "float32", tf.initializers.ones(), null, false);
            this.count = this.addWeight("count", [], "int32", tf.initializers.zeros(), null, false);
            this._meanArr = null;
            this._varArr = null;
            this.built = true;
        }

        call(inputs) {
            let x = inputs[0] || inputs;
            if (!this._meanArr) {
                this._meanArr = this.mean.read().dataSync();
                this._varArr = this.variance.read().dataSync();
            }
            const meanT = tf.tensor1d(this._meanArr);
            const varT = tf.tensor1d(this._varArr);
            const scale = tf.div(tf.scalar(1), tf.sqrt(tf.add(varT, tf.scalar(1e-5))));
            return tf.mul(tf.sub(x, meanT), scale);
        }

        computeOutputShape(inputShape) {
            return inputShape;
        }

        getConfig() {
            const config = super.getConfig();
            config.axis = this.axis;
            return config;
        }
    }
    tf.serialization.registerClass(Normalization);

    class Rescaling extends tf.layers.Layer {
        static className = "Rescaling";
        constructor(args) {
            super(args);
            this.scale = args.scale || 1 / 255;
            this.offset = args.offset || 0;
        }
        call(inputs) {
            let x = inputs[0] || inputs;
            return tf.add(tf.mul(x, this.scale), this.offset);
        }
        computeOutputShape(inputShape) { return inputShape; }
        getConfig() {
            const cfg = super.getConfig();
            cfg.scale = this.scale;
            cfg.offset = this.offset;
            return cfg;
        }
    }
    tf.serialization.registerClass(Rescaling);

    class L2 {
        static className = "L2";
        constructor(args) {
            this.l2 = args?.l2 ?? 0.01;
        }
        apply(args) {
            return tf.regularizers.l2({ l2: this.l2 }).apply(args);
        }
        getConfig() { return { l2: this.l2 }; }
    }
    tf.serialization.registerClass(L2);

    async function loadConfig() {
        if (config) return config;
        if (location.protocol === 'file:') {
            throw new Error('This app requires an HTTP server. Run: python -m http.server 8000 -d .');
        }
        const resp = await fetch("static/models/fawkes-config.json");
        config = await resp.json();
        return config;
    }

    async function loadTFJSModel(extractorName, onProgress) {
        if (modelLoaders[extractorName]) return modelLoaders[extractorName];

        const modelUrl = `static/models/tfjs/${extractorName}/model.json`;
        const modelJson = await (await fetch(modelUrl)).json();
        const hasRescaling = JSON.stringify(modelJson).includes('"class_name":"Rescaling"');

        console.log(`[DIAG] Loading model: ${extractorName}`);
        let model;
        try {
            model = await tf.loadLayersModel(modelUrl, { onProgress });
            console.log(`[DIAG] Model loaded OK: ${extractorName}, layers=${model.layers.length}`);
        } catch (e) {
            console.error(`[DIAG] Model load FAILED for ${extractorName}:`, e.message, e.stack);
            throw e;
        }

        modelLoaders[extractorName] = (inputTensor) => {
            const preprocessed = hasRescaling ? inputTensor : inputTensor.div(tf.scalar(255.0));
            let rawOutput;
            try {
                rawOutput = model.predict(preprocessed);
            } catch (e) {
                console.error(`[DIAG] model.predict FAILED for ${extractorName}:`, e.message);
                throw e;
            }
            const norm = tf.norm(rawOutput, 2, rawOutput.rank - 1, 1, true);
            return rawOutput.div(norm);
        };

        return modelLoaders[extractorName];
    }

    async function initModels(extractorNames, onProgress) {
        await Promise.all(extractorNames.map((n) => loadTFJSModel(n, onProgress)));
    }

        async function cloakImage(img, mode, onProgress, mimeType) {
        const cfg = await loadConfig();
        const modeCfg = cfg[mode] || cfg.low;

        await initModels(modeCfg.extractors, (fraction) => {
            onProgress?.({ step: "loading", fraction });
        });

        const canvas = FawkesPreprocess.imageToCanvas(img);
        const faces = await FaceDetector.detect(img);

        if (faces.length === 0) {
            throw new Error("No faces detected in the image.");
        }

        onProgress?.({ step: "detecting", totalFaces: faces.length });

        for (let i = 0; i < faces.length; i++) {
            onProgress?.({ step: "optimizing", faceIndex: i, totalFaces: faces.length });

            const { imageData, startEnd, squareSize } = FawkesPreprocess.cropFace(canvas, faces[i]);
            const faceChw = FawkesPreprocess.hwcToChw(
                FawkesPreprocess.imageDataToFloat32(imageData),
                112, 112
            );

            const loaders = modeCfg.extractors.map((n) => modelLoaders[n]);

            const cloakedChw = await FawkesOptimizer.computeCloak(
                faceChw, modeCfg, loaders,
                (p) => onProgress?.({
                    step: "optimizing",
                    faceIndex: i,
                    totalFaces: faces.length,
                    iteration: p.step,
                    maxStep: p.maxStep,
                    inputDist: p.inputDist,
                })
            );

            onProgress?.({ step: "merging", faceIndex: i, totalFaces: faces.length });

            FawkesMerge.mergeCloakedFace(canvas, cloakedChw, faceChw, faces[i], startEnd, squareSize);
        }

        const isLossy = mimeType === "image/jpeg" || mimeType === "image/webp";
        const blobOpts = isLossy ? { type: mimeType, quality: 0.92 } : { type: "image/png" };
        return new Promise((resolve) => {
            canvas.convertToBlob(blobOpts).then(resolve);
        });
    }

    return { loadConfig, cloakImage, initModels };
})();

if (typeof window !== "undefined") window.FawkesCloaker = FawkesCloaker;
