const FawkesOptimizer = (() => {
    const PLANE_SIZE = 112 * 112;

    function ssim(img1, img2, maxVal) {
        const C1 = Math.pow(0.01 * maxVal, 2);
        const C2 = Math.pow(0.03 * maxVal, 2);
        const mu1 = tf.mean(img1, [1, 2], true);
        const mu2 = tf.mean(img2, [1, 2], true);
        const diff1 = tf.sub(img1, mu1);
        const diff2 = tf.sub(img2, mu2);
        const sigma1_sq = tf.mean(tf.square(diff1), [1, 2], true);
        const sigma2_sq = tf.mean(tf.square(diff2), [1, 2], true);
        const sigma12 = tf.mean(tf.mul(diff1, diff2), [1, 2], true);
        const num = tf.mul(tf.add(tf.mul(2, tf.mul(mu1, mu2)), C1), tf.add(tf.mul(2, sigma12), C2));
        const den = tf.mul(tf.add(tf.add(tf.square(mu1), tf.square(mu2)), C1), tf.add(tf.add(sigma1_sq, sigma2_sq), C2));
        return tf.div(num, den);
    }

    async function computeCloak(faceChw, config, modelLoaders, onProgress) {
        const { th, maxStep, lr } = config;

        const sourceChw = new Float32Array(faceChw);
        const simgTanhChw = FawkesPreprocess.preprocessArctanh(sourceChw);

        let bestFeatureDist = 0;
        let bestAdvChw = new Float32Array(3 * PLANE_SIZE);

        const lrScaled = lr / 25.0;
        const rho = 0.95;
        const eps = 1e-6;

        const simgTanT = tf.tensor4d(FawkesPreprocess.chwToHwc(simgTanhChw, 112, 112), [1, 112, 112, 3]);
        const sourceT = tf.tensor4d(FawkesPreprocess.chwToHwc(sourceChw, 112, 112), [1, 112, 112, 3]);
        const modVar = tf.variable(tf.randomUniform([1, 112, 112, 3], -1e-4, 1e-4));
        const accumG = tf.variable(tf.fill([1, 112, 112, 3], eps));
        const accumU = tf.variable(tf.fill([1, 112, 112, 3], eps));
        const sourceEmbs = modelLoaders.map(l => l(sourceT));

        for (let step = 0; step < maxStep; step++) {
            const { inputDist, featureDist, gradT } = tf.tidy(() => {
                const aimgTanh = tf.add(simgTanT, modVar);
                const aimgRaw = tf.tanh(aimgTanh).div(FawkesPreprocess.TANH_CONSTANT).add(0.5).mul(255);
                let actMod = tf.clipByValue(tf.sub(aimgRaw, sourceT), -15, 15);
                const aimgRawClipped = tf.add(sourceT, actMod);

                const msssim = ssim(aimgRawClipped, sourceT, 255.0);
                const inputDist = tf.mean(tf.div(tf.sub(tf.onesLike(msssim), msssim), 2)).dataSync()[0];

                const gradsResult = tf.variableGrads(() => {
                    const aimgTanh2 = tf.add(simgTanT, modVar);
                    const aimgRaw2 = tf.tanh(aimgTanh2).div(FawkesPreprocess.TANH_CONSTANT).add(0.5).mul(255);
                    let actMod2 = tf.clipByValue(tf.sub(aimgRaw2, sourceT), -15, 15);
                    const aimgRawClipped2 = tf.add(sourceT, actMod2);

                    let totalFeatureDist = tf.scalar(0);
                    for (let i = 0; i < modelLoaders.length; i++) {
                        const embA = modelLoaders[i](aimgRawClipped2);
                        const embS = sourceEmbs[i];
                        const diff = tf.sub(embA, embS);
                        const scale = tf.sqrt(tf.sum(tf.square(embS), 1, true));
                        totalFeatureDist = tf.add(totalFeatureDist, tf.sum(tf.square(diff).div(scale)));
                    }
                    return totalFeatureDist.neg();
                }, [modVar]);

                const featureDist = -(gradsResult.value.dataSync()[0]);
                const gradT = tf.keep(Object.values(gradsResult.grads)[0]);

                return { inputDist, featureDist, gradT };
            });

            accumG.assign(tf.add(tf.mul(rho, accumG), tf.mul(1 - rho, tf.mul(gradT, gradT))));
            const dx = tf.mul(
                tf.div(tf.sqrt(tf.add(accumU, eps)), tf.sqrt(tf.add(accumG, eps))),
                gradT
            );
            accumU.assign(tf.add(tf.mul(rho, accumU), tf.mul(1 - rho, tf.mul(dx, dx))));
            modVar.assign(tf.sub(modVar, tf.mul(lrScaled, dx)));

            gradT.dispose();
            dx.dispose();

            if (inputDist <= th * 1.1 && featureDist > bestFeatureDist) {
                const bestT = tf.tidy(() => {
                    const aimgTanh = tf.add(simgTanT, modVar);
                    const aimgRaw = tf.tanh(aimgTanh).div(FawkesPreprocess.TANH_CONSTANT).add(0.5).mul(255);
                    let actMod = tf.clipByValue(tf.sub(aimgRaw, sourceT), -15, 15);
                    return tf.add(sourceT, actMod);
                });
                const bestArr = bestT.dataSync();
                bestT.dispose();
                for (let c = 0; c < 3; c++) {
                    for (let hw = 0; hw < PLANE_SIZE; hw++) {
                        bestAdvChw[c * PLANE_SIZE + hw] = bestArr[hw * 3 + c];
                    }
                }
                bestFeatureDist = featureDist;
            }

            if (onProgress) {
                onProgress({ step: step + 1, maxStep, inputDist, featureDist });
            }

            await tf.nextFrame();
        }

        const finalT = tf.tidy(() => {
            const aimgTanh = tf.add(simgTanT, modVar);
            const aimgRaw = tf.tanh(aimgTanh).div(FawkesPreprocess.TANH_CONSTANT).add(0.5).mul(255);
            let actMod = tf.clipByValue(tf.sub(aimgRaw, sourceT), -15, 15);
            return tf.add(sourceT, actMod);
        });
        const finalArr = finalT.dataSync();
        finalT.dispose();

        simgTanT.dispose();
        sourceT.dispose();
        modVar.dispose();
        accumG.dispose();
        accumU.dispose();
        sourceEmbs.forEach(e => e.dispose());

        if (bestFeatureDist > 0) {
            for (let i = 0; i < bestAdvChw.length; i++) {
                bestAdvChw[i] = Math.max(0, Math.min(255, bestAdvChw[i]));
            }
            return bestAdvChw;
        }

        const resultChw = new Float32Array(3 * PLANE_SIZE);
        for (let c = 0; c < 3; c++) {
            for (let hw = 0; hw < PLANE_SIZE; hw++) {
                resultChw[c * PLANE_SIZE + hw] = Math.max(0, Math.min(255, Math.round(finalArr[hw * 3 + c])));
            }
        }
        return resultChw;
    }

    return { computeCloak };
})();

if (typeof window !== "undefined") window.FawkesOptimizer = FawkesOptimizer;
