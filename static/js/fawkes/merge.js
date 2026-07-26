const FawkesMerge = (() => {
    function mergeCloakedFace(
        originalCanvas,
        cloakedFloat32Chw,
        originalFloat32Chw,
        bbox,
        startEnd,
        squareSize
    ) {
        const { x, y, width, height } = bbox;
        const { startX, endX, startY, endY } = startEnd;
        const longSize = Math.max(width, height) + FawkesPreprocess.MARGIN;

        const deltaChw = new Float32Array(cloakedFloat32Chw.length);
        for (let i = 0; i < deltaChw.length; i++) {
            deltaChw[i] = cloakedFloat32Chw[i] - originalFloat32Chw[i];
        }

        const resizedDelta = resizeChw(deltaChw, 112, 112, longSize, longSize);
        const faceDelta = extractFromSquare(resizedDelta, longSize, width, height, startX, startY);

        const origCtx = originalCanvas.getContext("2d");
        const origData = origCtx.getImageData(0, 0, originalCanvas.width, originalCanvas.height);
        const origW = originalCanvas.width;

        for (let row = 0; row < height; row++) {
            for (let col = 0; col < width; col++) {
                const srcX = x + col;
                const srcY = y + row;
                const dstIdx = (srcY * origW + srcX) * 4;
                const deltaIdx = (row * width + col) * 3;
                origData.data[dstIdx] = Math.max(0, Math.min(255,
                    Math.round(origData.data[dstIdx] + faceDelta[deltaIdx])));
                origData.data[dstIdx + 1] = Math.max(0, Math.min(255,
                    Math.round(origData.data[dstIdx + 1] + faceDelta[deltaIdx + 1])));
                origData.data[dstIdx + 2] = Math.max(0, Math.min(255,
                    Math.round(origData.data[dstIdx + 2] + faceDelta[deltaIdx + 2])));
            }
        }
        origCtx.putImageData(origData, 0, 0);

        return originalCanvas;
    }

    function embedInSquare(faceChw, faceW, faceH, squareSize, startX, startY) {
        const squareChw = new Float32Array(3 * squareSize * squareSize);
        for (let c = 0; c < 3; c++) {
            for (let row = 0; row < squareSize; row++) {
                for (let col = 0; col < squareSize; col++) {
                    squareChw[c * squareSize * squareSize + row * squareSize + col] = 128;
                }
            }
        }
        for (let c = 0; c < 3; c++) {
            for (let row = 0; row < faceH; row++) {
                for (let col = 0; col < faceW; col++) {
                    const sqX = startX + col;
                    const sqY = startY + row;
                    squareChw[c * squareSize * squareSize + sqY * squareSize + sqX] =
                        faceChw[c * faceW * faceH + row * faceW + col];
                }
            }
        }
        return squareChw;
    }

    function extractFromSquare(squareChw, squareSize, faceW, faceH, startX, startY) {
        const faceChw = new Float32Array(3 * faceW * faceH);
        for (let c = 0; c < 3; c++) {
            for (let row = 0; row < faceH; row++) {
                for (let col = 0; col < faceW; col++) {
                    const sqX = startX + col;
                    const sqY = startY + row;
                    faceChw[c * faceW * faceH + row * faceW + col] =
                        squareChw[c * squareSize * squareSize + sqY * squareSize + sqX];
                }
            }
        }
        return faceChw;
    }

    function resizeChw(chw, srcW, srcH, dstW, dstH) {
        const out = new Float32Array(3 * dstW * dstH);
        const xRatio = (srcW - 1) / dstW;
        const yRatio = (srcH - 1) / dstH;
        for (let c = 0; c < 3; c++) {
            const srcPlane = c * srcW * srcH;
            const dstPlane = c * dstW * dstH;
            for (let dy = 0; dy < dstH; dy++) {
                const srcY = dy * yRatio;
                const y0 = Math.floor(srcY);
                const y1 = Math.min(y0 + 1, srcH - 1);
                const fy = srcY - y0;
                for (let dx = 0; dx < dstW; dx++) {
                    const srcX = dx * xRatio;
                    const x0 = Math.floor(srcX);
                    const x1 = Math.min(x0 + 1, srcW - 1);
                    const fx = srcX - x0;
                    const v00 = chw[srcPlane + y0 * srcW + x0];
                    const v10 = chw[srcPlane + y0 * srcW + x1];
                    const v01 = chw[srcPlane + y1 * srcW + x0];
                    const v11 = chw[srcPlane + y1 * srcW + x1];
                    out[dstPlane + dy * dstW + dx] =
                        v00 * (1 - fx) * (1 - fy) +
                        v10 * fx * (1 - fy) +
                        v01 * (1 - fx) * fy +
                        v11 * fx * fy;
                }
            }
        }
        return out;
    }

    return { mergeCloakedFace };
})();

if (typeof window !== "undefined") window.FawkesMerge = FawkesMerge;
