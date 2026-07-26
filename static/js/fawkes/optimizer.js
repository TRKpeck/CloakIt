const FawkesOptimizer = (() => {
    const IMAGE_SHAPE = [112, 112, 3];
    const PLANE_SIZE = 112 * 112;

    function ssim(img1, img2, maxVal) {
        const C1 = Math.pow(0.01 * maxVal, 2);
        const C2 = Math.pow(0.03 * maxVal, 2);
        const mu1 = tf.mean(img1, [1, 2], true);
        const mu2 = tf.mean(img2, [1, 2], true);
        const sigma1_sq = tf.mean(tf.square(tf.sub(img1, mu1)), [1, 2], true);
        const sigma2_sq = tf.mean(tf.square(tf.sub(img2, mu2)), [1, 2], true);
        const sigma12 = tf.mean(tf.mul(tf.sub(img1, mu1), tf.sub(img2, mu2)), [1, 2], true);
        const num = tf.mul(tf.add(tf.mul(2, tf.mul(mu1, mu2)), C1), tf.add(tf.mul(2, sigma12), C2));
        const den = tf.mul(tf.add(tf.add(tf.square(mu1), tf.square(mu2)), C1), tf.add(tf.add(sigma1_sq, sigma2_sq), C2));
        return tf.div(num, den);
    }

    function chwToTensor(chwFlat) {
        const hwc = new Float32Array(PLANE_SIZE * 3);
        for (let c = 0; c < 3; c++) {
            for (let hw = 0; hw < PLANE_SIZE; hw++) {
                hwc[hw * 3 + c] = chwFlat[c * PLANE_SIZE + hw];
            }
        }
        return tf.tensor4d(hwc, [1, 112, 112, 3]);
    }

    function tensorToChw(tensor) {
        const hwc = tensor.dataSync();
        const chw = new Float32Array(3 * PLANE_SIZE);
        for (let c = 0; c < 3; c++) {
            for (let hw = 0; hw < PLANE_SIZE; hw++) {
                chw[c * PLANE_SIZE + hw] = hwc[hw * 3 + c];
            }
        }
        return chw;
    }

    function clipModifier(modFlat) {
        for (let i = 0; i < modFlat.length; i++) {
            modFlat[i] = Math.max(-15, Math.min(15, modFlat[i]));
        }
    }

    async function computeCloak(faceChw, config, modelLoaders, onProgress) {
        const { th, maxStep, lr } = config;

        const sourceChw = new Float32Array(faceChw);
        const simgTanhChw = FawkesPreprocess.preprocessArctanh(sourceChw);

        let modifierFlat = new Float32Array(3 * PLANE_SIZE);
        for (let i = 0; i < modifierFlat.length; i++) {
            modifierFlat[i] = (Math.random() * 2 - 1) * 1e-4;
        }

        let bestFeatureDist = 0;
        let bestAdvChw = new Float32Array(3 * PLANE_SIZE);

        const constDiffFlat = new Float32Array(1).fill(1.0);
        const outsideList = new Float32Array(1).fill(1.0);

        const lrScaled = lr / 25.0;
        const rho = 0.95;
        const eps = 1e-6;
        let accumG = new Float32Array(modifierFlat.length).fill(eps);
        let accumU = new Float32Array(modifierFlat.length).fill(eps);

        for (let step = 0; step < maxStep; step++) {
            const { distRawData, inputDistAvg, gradChw, featureDist } = tf.tidy(() => {
                const simgTanhHwc = FawkesPreprocess.chwToHwc(simgTanhChw, 112, 112);
                const sourceHwc = FawkesPreprocess.chwToHwc(sourceChw, 112, 112);
                const simgTanT = tf.tensor4d(simgTanhHwc, [1, 112, 112, 3]);
                const sourceT = tf.tensor4d(sourceHwc, [1, 112, 112, 3]);

                const aimgTanhChw = FawkesPreprocess.reverseArctanh(
                    addFlat(simgTanhChw, modifierFlat)
                );
                let actualModifier = subFlat(aimgTanhChw, sourceChw);
                clipModifier(actualModifier);
                const aimgRawChw = addFlat(sourceChw, actualModifier);

                const aimgRawHwc = FawkesPreprocess.chwToHwc(aimgRawChw, 112, 112);
                const aimgRawT = tf.tensor4d(aimgRawHwc, [1, 112, 112, 3]);
                const simgRawT = tf.tensor4d(sourceHwc, [1, 112, 112, 3]);

                const msssim = ssim(aimgRawT, simgRawT, 255.0);
                const distRaw = tf.div(tf.sub(tf.onesLike(msssim), msssim), 2.0);
                const dist = tf.maximum(tf.sub(distRaw, th), 0.0);
                const inputDistAvg = tf.mean(distRaw);
                const distRawData = distRaw.dataSync();
                const inputDistAvgVal = inputDistAvg.dataSync()[0];
                dist.dispose();
                inputDistAvg.dispose();

                const modVar = tf.variable(
                    tf.tensor4d(FawkesPreprocess.chwToHwc(modifierFlat, 112, 112), [1, 112, 112, 3])
                );

                let gradsMap, lossVal;
                try {
                    const gradsResult = tf.variableGrads(() => {
                        const aimgTanh = tf.add(simgTanT, modVar);
                        const aimgRaw = tf.tanh(aimgTanh).div(FawkesPreprocess.TANH_CONSTANT).add(0.5).mul(255);

                        let actMod = tf.sub(aimgRaw, sourceT);
                        actMod = tf.clipByValue(actMod, -15, 15);
                        const aimgRawClipped = tf.add(sourceT, actMod);

                        let totalFeatureDist = tf.scalar(0);

                        for (const loader of modelLoaders) {
                            let embA, embS;
                            try {
                                embA = loader(aimgRawClipped);
                            } catch (e) {
                                console.error(`[DIAG] loader(adv) FAILED at step ${step}:`, e.message);
                                throw e;
                            }
                            try {
                                embS = loader(sourceT);
                            } catch (e) {
                                console.error(`[DIAG] loader(source) FAILED at step ${step}:`, e.message);
                                throw e;
                            }
                            const diff = tf.sub(embA, embS);
                            const scale = tf.sqrt(tf.sum(tf.square(embS), 1, true));
                            const featDist = tf.sum(tf.square(diff).div(scale));
                            totalFeatureDist = tf.add(totalFeatureDist, featDist);
                        }

                        return totalFeatureDist.neg();
                    }, [modVar]);
                    gradsMap = gradsResult.grads;
                    lossVal = gradsResult.value;
                } catch (e) {
                    console.error(`[DIAG] variableGrads FAILED at step ${step}:`, e.message, e.stack);
                    throw e;
                }

                const gradTensor = Object.values(gradsMap)[0];
                const gradHwc = gradTensor.dataSync();
                const featureDist = lossVal.dataSync()[0] * -1;

                const gradChw = FawkesPreprocess.hwcToChw(gradHwc, 112, 112);

                return { distRawData, inputDistAvg: inputDistAvgVal, gradChw, featureDist };
            });

            let inputDist = 0;
            for (let c = 0; c < distRawData.length; c++) inputDist += distRawData[c];
            inputDist /= distRawData.length;

            if (inputDist <= th * 0.9 && constDiffFlat[0] <= 129) {
                constDiffFlat[0] *= 2;
                if (outsideList[0] === -1) constDiffFlat[0] = 1;
                outsideList[0] = 1;
            } else if (inputDist >= th * 1.1 && constDiffFlat[0] >= 1 / 129) {
                constDiffFlat[0] /= 2;
                if (outsideList[0] === 1) constDiffFlat[0] = 1;
                outsideList[0] = -1;
            } else {
                constDiffFlat[0] = 1.0;
                outsideList[0] = 0;
            }

            if (step === 0) {
                for (let i = 0; i < modifierFlat.length; i++) {
                    modifierFlat[i] -= Math.sign(gradChw[i]) * 0.01;
                }
            }

            for (let i = 0; i < modifierFlat.length; i++) {
                const g = gradChw[i];
                accumG[i] = rho * accumG[i] + (1 - rho) * g * g;
                const dx = (Math.sqrt(accumU[i] + eps) / Math.sqrt(accumG[i] + eps)) * g;
                accumU[i] = rho * accumU[i] + (1 - rho) * dx * dx;
                modifierFlat[i] -= lrScaled * dx;
            }

            if (inputDist <= th * 1.1 && featureDist > bestFeatureDist) {
                bestFeatureDist = featureDist;
                bestAdvChw.set(FawkesPreprocess.reverseArctanh(addFlat(simgTanhChw, modifierFlat)));
            }

            if (onProgress) {
                onProgress({ step: step + 1, maxStep, inputDist, featureDist });
            }

            if (step % 5 === 0) await tf.nextFrame();
        }

        let resultChw = FawkesPreprocess.reverseArctanh(addFlat(simgTanhChw, modifierFlat));
        for (let i = 0; i < resultChw.length; i++) {
            resultChw[i] = Math.max(0, Math.min(255, resultChw[i]));
        }

        return bestFeatureDist > 0 ? bestAdvChw : resultChw;
    }

    function addFlat(a, b) {
        const out = new Float32Array(a.length);
        for (let i = 0; i < a.length; i++) out[i] = a[i] + b[i];
        return out;
    }

    function subFlat(a, b) {
        const out = new Float32Array(a.length);
        for (let i = 0; i < a.length; i++) out[i] = a[i] - b[i];
        return out;
    }

    return { computeCloak, chwToTensor, tensorToChw };
})();

if (typeof window !== "undefined") window.FawkesOptimizer = FawkesOptimizer;
