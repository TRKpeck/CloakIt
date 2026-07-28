const FawkesPreprocess = (() => {
    const TANH_CONSTANT = 2 - 1e-6;
    const IMG_SIZE = 112;
    const MARGIN = 30;

    function resizeImage(imageData, targetW, targetH) {
        const canvas = new OffscreenCanvas(targetW, targetH);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(imageData, 0, 0, targetW, targetH);
        return ctx.getImageData(0, 0, targetW, targetH);
    }

    function cropFace(originalCanvas, bbox) {
        const { x, y, width, height } = bbox;
        const longSize = Math.max(width, height) + MARGIN;

        const meanR = 128, meanG = 128, meanB = 128;
        const squareCanvas = new OffscreenCanvas(longSize, longSize);
        const ctx = squareCanvas.getContext("2d");
        ctx.fillStyle = `rgb(${meanR},${meanG},${meanB})`;
        ctx.fillRect(0, 0, longSize, longSize);

        const startX = Math.floor((longSize - width) / 2);
        const startY = Math.floor((longSize - height) / 2);
        ctx.drawImage(originalCanvas, x, y, width, height, startX, startY, width, height);

        const cropped = resizeImage(squareCanvas, IMG_SIZE, IMG_SIZE);
        return {
            imageData: cropped,
            startEnd: { startX, endX: startX + width, startY, endY: startY + height },
            squareSize: longSize,
        };
    }

    function imageDataToChw(imageData) {
        const { data, width, height } = imageData;
        const planeSize = height * width;
        const chw = new Float32Array(3 * planeSize);
        for (let i = 0, j = 0; i < data.length; i += 4, j++) {
            chw[0 * planeSize + j] = data[i];
            chw[1 * planeSize + j] = data[i + 1];
            chw[2 * planeSize + j] = data[i + 2];
        }
        return chw;
    }

    function imageDataToFloat32(imageData) {
        const { data, width, height } = imageData;
        const arr = new Float32Array(1 * height * width * 3);
        for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
            arr[j] = data[i];
            arr[j + 1] = data[i + 1];
            arr[j + 2] = data[i + 2];
        }
        return arr;
    }

    function preprocessArctanh(float32Chw) {
        const out = new Float32Array(float32Chw.length);
        for (let i = 0; i < float32Chw.length; i++) {
            let v = float32Chw[i] / 255.0;
            v = v - 0.5;
            v = v * TANH_CONSTANT;
            out[i] = Math.atanh(Math.max(-0.999999, Math.min(0.999999, v)));
        }
        return out;
    }

    function reverseArctanh(tanhArr) {
        const out = new Float32Array(tanhArr.length);
        for (let i = 0; i < tanhArr.length; i++) {
            out[i] = (Math.tanh(tanhArr[i]) / TANH_CONSTANT + 0.5) * 255;
        }
        return out;
    }

    function chwToHwc(chw, height, width) {
        const hwc = new Float32Array(height * width * 3);
        const channels = 3;
        const planeSize = height * width;
        for (let c = 0; c < channels; c++) {
            for (let hw = 0; hw < planeSize; hw++) {
                hwc[hw * channels + c] = chw[c * planeSize + hw];
            }
        }
        return hwc;
    }

    function hwcToChw(hwc, height, width) {
        const chw = new Float32Array(3 * height * width);
        const channels = 3;
        const planeSize = height * width;
        for (let c = 0; c < channels; c++) {
            for (let hw = 0; hw < planeSize; hw++) {
                chw[c * planeSize + hw] = hwc[hw * channels + c];
            }
        }
        return chw;
    }

    function float32ToImageData(float32Hwc, width, height) {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < width * height; i++) {
            data[i * 4] = Math.max(0, Math.min(255, Math.round(float32Hwc[i * 3])));
            data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(float32Hwc[i * 3 + 1])));
            data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(float32Hwc[i * 3 + 2])));
            data[i * 4 + 3] = 255;
        }
        return new ImageData(data, width, height);
    }

    function imageToCanvas(img) {
        const canvas = new OffscreenCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return canvas;
    }

    return {
        TANH_CONSTANT,
        IMG_SIZE,
        MARGIN,
        resizeImage,
        cropFace,
        imageDataToChw,
        imageDataToFloat32,
        preprocessArctanh,
        reverseArctanh,
        chwToHwc,
        hwcToChw,
        float32ToImageData,
        imageToCanvas,
    };
})();

if (typeof window !== "undefined") window.FawkesPreprocess = FawkesPreprocess;
