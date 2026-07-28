(() => {
    const dropZone = document.getElementById('drop-zone');
    const placeholderText = document.getElementById('placeholder-text'); // Added selector
    const fileInput = document.getElementById('file-input');
    const editorPanel = document.getElementById('editor-panel');
    const processBtn = document.getElementById('process-btn');
    const intensitySelector = document.getElementById('intensity-selector');
    const thumbnailGrid = document.getElementById('thumbnail-grid');
    const cloakerProgress = document.getElementById('cloaker-progress');
    const progressStep = document.getElementById('progress-step');
    const progressDetail = document.getElementById('progress-detail');
    const progressBar = document.getElementById('progress-bar');
    const progressTime = document.getElementById('progress-time');
    const completionState = document.getElementById('completion-state');
    const downloadAllBtn = document.getElementById('download-all-btn');
    const resetBtn = document.getElementById('reset-btn');
    const errorModal = document.getElementById('error-modal');
    const errorBackdrop = document.getElementById('error-backdrop');
    const errorTitle = document.getElementById('error-title');
    const errorMessage = document.getElementById('error-message');
    const errorClose = document.getElementById('error-close');
    const errorDismiss = document.getElementById('error-dismiss');

    const tabMetadata = document.getElementById('tab-metadata');
    const tabCloaker = document.getElementById('tab-cloaker');
    const tabBoth = document.getElementById('tab-both');
    const tabs = [tabMetadata, tabCloaker, tabBoth];

    let fileQueue = [];
    let outputPack = [];
    let activeMode = 'metadata';
    let selectedIntensity = 'low';
    let processing = false;
    let startTime = 0;

    // FIXED: Adjusted these classes to meet your styling specs
    const ACTIVE_TAB = 'bg-cloak text-white shadow-sm';
    const INACTIVE_TAB = 'bg-white text-cloak';
    const ACTIVE_INTENSITY = 'bg-cloak text-white shadow-sm hover:text-white';
    const INACTIVE_INTENSITY = 'bg-white text-cloak';

    function setActiveTab(tab) {
        tabs.forEach(t => {
            t.classList.remove(...ACTIVE_TAB.split(' '));
            t.classList.add(...INACTIVE_TAB.split(' '));
            t.setAttribute('aria-selected', 'false');
        });
        tab.classList.remove(...INACTIVE_TAB.split(' '));
        tab.classList.add(...ACTIVE_TAB.split(' '));
        tab.setAttribute('aria-selected', 'true');

        // Handles the interface switch upon any tab interaction
        if (placeholderText && dropZone) {
            placeholderText.classList.add('hidden');
            dropZone.classList.remove('hidden');
        }
    }

    function setActiveIntensity(btn) {
        document.querySelectorAll('.intensity-btn').forEach(b => {
            b.classList.remove(...ACTIVE_INTENSITY.split(' '));
            b.classList.add(...INACTIVE_INTENSITY.split(' '));
        });
        btn.classList.remove(...INACTIVE_INTENSITY.split(' '));
        btn.classList.add(...ACTIVE_INTENSITY.split(' '));
        selectedIntensity = btn.dataset.intensity;
    }

    function showIntensity(value) {
        if (value) {
            intensitySelector.classList.remove('hidden');
        } else {
            intensitySelector.classList.add('hidden');
        }
    }

    function showEditor() {
        editorPanel.classList.remove('hidden');
        completionState.classList.add('hidden');
        processBtn.classList.remove('hidden');
    }

    function showError(title, message) {
        errorTitle.textContent = title;
        errorMessage.textContent = message;
        errorModal.classList.remove('hidden');
    }

    function hideError() {
        errorModal.classList.add('hidden');
    }

    function renderThumbnailGrid() {
        thumbnailGrid.innerHTML = '';
        if (fileQueue.length === 0) {
            thumbnailGrid.classList.add('hidden');
            return;
        }
        thumbnailGrid.classList.remove('hidden');

        fileQueue.forEach((file, index) => {
            const card = document.createElement('div');
            card.className = 'bg-cloak-surface rounded-xl p-3 relative group';
            card.dataset.index = index;

            const img = document.createElement('img');
            img.className = 'w-full aspect-square object-cover rounded-lg';
            img.src = URL.createObjectURL(file);

            const trash = document.createElement('button');
            trash.className = 'absolute top-2 right-2 w-7 h-7 rounded-full bg-white/80 flex items-center justify-center text-cloak-light hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all duration-200';
            trash.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>';
            trash.addEventListener('click', (e) => {
                e.stopPropagation();
                fileQueue.splice(index, 1);
                renderThumbnailGrid();
                if (fileQueue.length === 0) {
                    editorPanel.classList.add('hidden');
                }
            });

            const name = document.createElement('p');
            name.className = 'text-xs text-cloak-light mt-2 truncate';
            name.textContent = file.name;

            const badge = document.createElement('span');
            badge.className = 'text-[10px] font-medium text-cloak-light bg-white rounded-full px-2 py-0.5 mt-1 inline-block';
            badge.textContent = 'Queued';
            badge.dataset.badge = index;

            card.appendChild(img);
            card.appendChild(trash);
            card.appendChild(name);
            card.appendChild(badge);
            thumbnailGrid.appendChild(card);
        });
    }

    function updateBadge(index, text) {
        const badge = thumbnailGrid.querySelector(`[data-badge="${index}"]`);
        if (badge) badge.textContent = text;
    }

    function updateProgress(step, detail, pct, timeLeft) {
        cloakerProgress.classList.remove('hidden');
        progressStep.textContent = step;
        if (detail) progressDetail.textContent = detail;
        progressBar.style.width = `${pct}%`;
        if (timeLeft !== undefined) {
            progressTime.textContent = timeLeft > 0 ? `Time left: ${timeLeft}s` : '';
        }
    }

    function resetProgress() {
        cloakerProgress.classList.add('hidden');
        progressBar.style.width = '0%';
        progressTime.textContent = '';
    }

    function estimateTimeLeft(currentIndex, total) {
        if (currentIndex === 0) return '';
        const elapsed = (Date.now() - startTime) / 1000;
        const perFile = elapsed / currentIndex;
        const remaining = Math.ceil(perFile * (total - currentIndex));
        return remaining;
    }

    function setProcessing(value) {
        processing = value;
        processBtn.disabled = value;
        if (value) {
            processBtn.textContent = 'Processing...';
            processBtn.classList.add('opacity-70', 'cursor-not-allowed');
        } else {
            processBtn.textContent = 'Begin';
            processBtn.classList.remove('opacity-70', 'cursor-not-allowed');
        }
    }

    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('border-cloak', 'bg-cloak-surface/80');
    });
    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('border-cloak', 'bg-cloak-surface/80');
    });
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('border-cloak', 'bg-cloak-surface/80');
        handleIncomingFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener('change', (e) => handleIncomingFiles(e.target.files));

    function handleIncomingFiles(files) {
        const validFiles = Array.from(files).filter(f => {
            if (!f.type.match(/^image\/(png|jpeg|jpg)$/)) {
                showError('File format not supported', `"${f.name}" cannot be processed. Please upload PNG or JPEG images.`);
                return false;
            }
            if (f.size > 50 * 1024 * 1024) {
                showError('File too large', `"${f.name}" exceeds the 50 MB size limit.`);
                return false;
            }
            return true;
        });

        if (validFiles.length === 0) return;

        fileQueue = fileQueue.concat(validFiles);
        showEditor();
        renderThumbnailGrid();
    }

    function stripMetadata(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);
                    canvas.toBlob((blob) => {
                        if (blob) resolve(blob);
                        else reject(new Error('Canvas conversion failed'));
                    }, file.type || 'image/jpeg', 0.95);
                };
                img.onerror = () => reject(new Error('Failed to load image'));
                img.src = e.target.result;
            };
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsDataURL(file);
        });
    }

    function cloakFile(file, mode) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = async () => {
                    try {
                        const blob = await FawkesCloaker.cloakImage(img, mode, (progress) => {
                            updateCloakerProgress(progress);
                        });
                        resolve(blob);
                    } catch (err) {
                        reject(err);
                    }
                };
                img.onerror = () => reject(new Error('Failed to load image for cloaking'));
                img.src = e.target.result;
            };
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsDataURL(file);
        });
    }

    function updateCloakerProgress(progress) {
        if (progress.step === 'loading') {
            const pct = Math.round((progress.fraction || 0) * 10);
            updateProgress('Loading models...', `${pct}% downloaded`, pct);
        } else if (progress.step === 'detecting') {
            updateProgress('Detecting faces...', `Found ${progress.totalFaces} face(s)`, 10);
        } else if (progress.step === 'optimizing') {
            const pct = 10 + Math.round((progress.iteration / progress.maxStep) * 70);
            updateProgress(
                `Optimizing (${progress.iteration}/${progress.maxStep})`,
                `Face ${progress.faceIndex + 1}/${progress.totalFaces}`,
                pct
            );
        } else if (progress.step === 'merging') {
            updateProgress(
                'Merging perturbations...',
                `Face ${progress.faceIndex + 1}/${progress.totalFaces}`,
                90
            );
        }
    }

    async function processFiles() {
        if (fileQueue.length === 0) return;
        if (processing) return;

        setProcessing(true);
        startTime = Date.now();
        outputPack = [];

        try {
            for (let i = 0; i < fileQueue.length; i++) {
                const file = fileQueue[i];
                updateBadge(i, 'Processing');

                try {
                    let blob;

                    if (activeMode === 'metadata') {
                        updateProgress('Stripping metadata...', `File ${i + 1}/${fileQueue.length}`, (i / fileQueue.length) * 100);
                        blob = await stripMetadata(file);
                    } else if (activeMode === 'cloaker') {
                        blob = await cloakFile(file, selectedIntensity);
                    } else {
                        console.log(`[DEBUGGER] ${activeMode}`);
                        blob = await cloakFile(file, selectedIntensity);
                        const cleanFile = new File([blob], file.name, { type: file.type });
                        updateProgress('Stripping metadata...', `File ${i + 1}/${fileQueue.length}`, (i / fileQueue.length) * 100);
                        blob = await stripMetadata(cleanFile);
                    }

                    const suffix = activeMode === 'metadata' ? '_REM' : activeMode === 'cloaker' ? '_CLK' : '_RC';
                    const dotIdx = file.name.lastIndexOf('.');
                    const baseName = dotIdx > -1 ? file.name.slice(0, dotIdx) : file.name;
                    const ext = dotIdx > -1 ? file.name.slice(dotIdx) : '';
                    outputPack.push({ name: `${baseName}${suffix}${ext}`, blob });
                    updateBadge(i, 'Ready');
                } catch (err) {
                    console.error(`Failed to process ${file.name}:`, err);
                    updateBadge(i, 'Failed');
                    if (activeMode !== 'metadata') {
                        showError('Processing failed', `"${file.name}" could not be processed. ${err.message}`);
                    }
                }

                const timeLeft = estimateTimeLeft(i + 1, fileQueue.length);
                const pct = Math.round(((i + 1) / fileQueue.length) * 100);
                if (activeMode === 'metadata') {
                    updateProgress('Stripping metadata...', `File ${i + 1}/${fileQueue.length}`, pct, timeLeft);
                }
            }

            resetProgress();
            showCompletion();
        } catch (err) {
            console.error('Processing error:', err);
            showError('Something went wrong', err.message || 'An unexpected error occurred during processing.');
            resetProgress();
        } finally {
            setProcessing(false);
        }
    }

    function showCompletion() {
        processBtn.classList.add('hidden');
        completionState.classList.remove('hidden');
        if (outputPack.length === 1) {
            downloadAllBtn.textContent = 'Download';
        } else {
            downloadAllBtn.textContent = `Download All (${outputPack.length})`;
        }
    }

    function saveBlob(blob, fileName) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
    }

    async function downloadAll() {
        if (outputPack.length === 0) return;

        if (outputPack.length === 1) {
            saveBlob(outputPack[0].blob, outputPack[0].name);
            return;
        }

        const archive = new JSZip();
        outputPack.forEach(item => archive.file(item.name, item.blob));
        const zipBlob = await archive.generateAsync({ type: 'blob' });
        saveBlob(zipBlob, 'cloakit_files.zip');
    }

    function resetUI() {
        fileQueue = [];
        outputPack = [];
        editorPanel.classList.add('hidden');
        thumbnailGrid.classList.add('hidden');
        thumbnailGrid.innerHTML = '';
        completionState.classList.add('hidden');
        processBtn.classList.remove('hidden');
        resetProgress();
        fileInput.value = '';
    }

    processBtn.addEventListener('click', processFiles);
    downloadAllBtn.addEventListener('click', downloadAll);
    resetBtn.addEventListener('click', resetUI);

    errorDismiss.addEventListener('click', hideError);
    errorClose.addEventListener('click', hideError);
    errorBackdrop.addEventListener('click', hideError);

    tabMetadata.addEventListener('click', () => {
        activeMode = 'metadata';
        setActiveTab(tabMetadata);
        showIntensity(false);
        processBtn.textContent = 'Begin';
    });

    tabCloaker.addEventListener('click', () => {
        activeMode = 'cloaker';
        setActiveTab(tabCloaker);
        showIntensity(true);
        processBtn.textContent = 'Begin';
    });

    tabBoth.addEventListener('click', () => {
        activeMode = 'both';
        setActiveTab(tabBoth);
        showIntensity(true);
        processBtn.textContent = 'Begin';
    });

    document.querySelectorAll('.intensity-btn').forEach(btn => {
        btn.addEventListener('click', () => setActiveIntensity(btn));
    });
})();
