const FaceDetector = (() => {
    let detector = null;

    async function init() {
        if (detector) return;
        const vision = await import(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.js"
        );
        const filesetResolver = await vision.FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm"
        );
        detector = await vision.FaceDetector.createFromOptions(filesetResolver, {
            baseOptions: {
                modelAssetPath:
                    "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite",
                delegate: "GPU",
            },
            runningMode: "IMAGE",
            minDetectionConfidence: 0.95,
            minSuppressionThreshold: 0.3,
        });
    }

    const MAX_FACES = 5;

    async function detect(imageElement) {
        await init();
        const results = detector.detect(imageElement);
        const faces = [];
        const w = imageElement.naturalWidth || imageElement.width;
        const h = imageElement.naturalHeight || imageElement.height;

        for (const detection of results.detections) {
            const box = detection.boundingBox;
            const confidence = detection.categories[0]?.score || 0;
            if (confidence < 0.9) continue;

            let x = Math.max(0, Math.round(box.originX));
            let y = Math.max(0, Math.round(box.originY));
            let bw = Math.round(box.width);
            let bh = Math.round(box.height);

            if (bw < 30 || bh < 30) continue;
            if (x + bw > w) bw = w - x;
            if (y + bh > h) bh = h - y;

            faces.push({ x, y, width: bw, height: bh, confidence });
        }

        faces.sort((a, b) => b.confidence - a.confidence);
        return faces.slice(0, MAX_FACES);
    }

    return { init, detect };
})();

if (typeof window !== "undefined") window.FaceDetector = FaceDetector;
