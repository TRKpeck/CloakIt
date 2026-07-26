const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const editorPanel = document.getElementById('editor-panel');
const processBtn = document.getElementById('process-btn');
const cloakerSettings = document.getElementById('cloaker-settings');
const cloakerProgress = document.getElementById('cloaker-progress');
const progressStep = document.getElementById('progress-step');
const progressDetail = document.getElementById('progress-detail');
const progressBar = document.getElementById('progress-bar');

const CONCURRENT_LIMIT = window.navigator.hardwareConcurrency || 4;
let fileQueue = [];
let outputPack = [];
let activeMode = 'metadata';

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('border-blue-500'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-blue-500'));
dropZone.addEventListener('drop', (e) => { e.preventDefault(); handleIncomingFiles(e.dataTransfer.files); });
fileInput.addEventListener('change', (e) => handleIncomingFiles(e.target.files));

function updateRegistryLog(message) {
    console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
}

function handleIncomingFiles(files) {
    fileQueue = Array.from(files);
    if(fileQueue.length === 0) return;

    updateRegistryLog(`Staged ${fileQueue.length} assets into local volatile buffer.`);

    editorPanel.style.display = "block";
    editorPanel.classList.remove('hidden');

    const firstFile = fileQueue[0];
    if (firstFile.type.startsWith('image/')) {
        const previewImg = document.getElementById('image-preview');
        const dropIcon = document.getElementById('drop-icon');
        const dropText = document.getElementById('drop-text');

        previewImg.src = URL.createObjectURL(firstFile);

        previewImg.classList.remove('hidden');
        dropIcon.style.display = 'none';
        dropText.textContent = `${firstFile.name}`;
    }
}

const coreWorker = new Worker('/static/js/exif-worker.js');

function dispatchToWorker(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = function(event) {
            const img = new Image();
            img.onload = function() {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;

                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);

                canvas.toBlob((cleanBlob) => {
                    if (cleanBlob) {
                        outputPack.push({ name: file.name, blob: cleanBlob });
                        resolve();
                    } else {
                        reject(new Error("Canvas blob conversion failed."));
                    }
                }, file.type || 'image/jpeg', 0.95);
            };

            img.onerror = () => reject(new Error("Failed to load image into memory."));
            img.src = event.target.result;
        };

        reader.onerror = () => reject(new Error("FileReader failed to read file."));
        reader.readAsDataURL(file);
    });
}

function dispatchToCloaker(file, options) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = function(event) {
            const img = new Image();
            img.onload = async () => {
                try {
                    const blob = await FawkesCloaker.cloakImage(img, options.mode, (progress) => {
                        updateCloakerProgress(progress);
                    });
                    outputPack.push({ name: file.name, blob: blob });
                    resolve();
                } catch (err) {
                    reject(err);
                }
            };

            img.onerror = () => reject(new Error("Failed to load image for cloaking."));
            img.src = event.target.result;
        };

        reader.onerror = () => reject(new Error("FileReader failed to read file."));
        reader.readAsDataURL(file);
    });
}

function updateCloakerProgress(progress) {
    if (!cloakerProgress) return;

    cloakerProgress.classList.remove('hidden');

    if (progress.step === 'loading') {
        const pct = Math.round((progress.fraction || 0) * 10);
        progressStep.textContent = 'Loading Fawkes models...';
        progressDetail.textContent = `${pct}% downloaded`;
        progressBar.style.width = `${pct}%`;
    } else if (progress.step === 'detecting') {
        progressStep.textContent = 'Detecting faces...';
        progressDetail.textContent = `Found ${progress.totalFaces} face(s)`;
        progressBar.style.width = '10%';
    } else if (progress.step === 'optimizing') {
        const pct = 10 + Math.round((progress.iteration / progress.maxStep) * 70);
        progressStep.textContent = `Optimizing cloak (${progress.iteration}/${progress.maxStep})...`;
        progressDetail.textContent = `Face ${progress.faceIndex + 1}/${progress.totalFaces}`;
        progressBar.style.width = `${pct}%`;
    } else if (progress.step === 'merging') {
        progressStep.textContent = 'Merging perturbations...';
        progressDetail.textContent = `Face ${progress.faceIndex + 1}/${progress.totalFaces}`;
        progressBar.style.width = '90%';
    }
}

function resetCloakerProgress() {
    if (cloakerProgress) cloakerProgress.classList.add('hidden');
    if (progressBar) progressBar.style.width = '0%';
}

document.getElementById('process-btn').addEventListener('click', async () => {
    if (!fileQueue || fileQueue.length === 0) {
        alert("Please select or drop at least one image first!");
        return;
    }

    const processBtn = document.getElementById('process-btn');
    const originalText = processBtn.innerHTML;
    processBtn.disabled = true;
    processBtn.innerHTML = "⏳ Processing Images...";

    const dropText = document.getElementById('drop-text');
    const dropSubtext = document.querySelector('#drop-zone p.text-xs');
    const previewGrid = document.getElementById('preview-grid');

    try {
        for (let i = 0; i < fileQueue.length; i++) {
            const file = fileQueue[i];

            if (activeMode === 'metadata') {
                await dispatchToWorker(file);
            } else {
                const modeInput = document.querySelector('input[name="cloak-mode"]:checked');
                const selectedMode = modeInput ? modeInput.value : 'low';
                await dispatchToCloaker(file, { mode: selectedMode });
            }

            const processedItem = outputPack.pop();

            if (processedItem && processedItem.blob) {
                const prefix = activeMode === 'cloaker' ? 'cloaked_' : 'cleaned_';
                saveBlobToHardware(processedItem.blob, `${prefix}${processedItem.name}`);
            }
        }

        fileQueue = [];
        if (previewGrid) {
            previewGrid.innerHTML = '';
            previewGrid.classList.add('hidden');
        }

        dropText.textContent = "Processing Complete! Drop more files here.";
        if (dropSubtext) dropSubtext.classList.remove('hidden');

        if (editorPanel) editorPanel.classList.add('hidden');
        resetCloakerProgress();

    } catch (error) {
        console.error("Processing Error:", error);
        alert(`An error occurred: ${error.message}\nCheck the browser console (F12) for details.`);
        resetCloakerProgress();
    } finally {
        processBtn.disabled = false;
        processBtn.innerHTML = originalText;
    }
});

async function triggerUniversalExport() {
    if (outputPack.length === 0) return;

    if (outputPack.length === 1) {
        saveBlobToHardware(outputPack[0].blob, `cleared_${outputPack[0].name}`);
        return;
    }

    updateRegistryLog("Packaging processed batch files into a unified ZIP archive...");
    const archive = new JSZip();

    outputPack.forEach(item => {
        archive.file(`cleared_${item.name}`, item.blob);
    });

    const bundledZipBlob = await archive.generateAsync({ type: "blob" });
    saveBlobToHardware(bundledZipBlob, "privacy_secured_pack.zip");
}

function saveBlobToHardware(blob, fileName) {
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = URL.createObjectURL(blob);
    downloadAnchor.download = fileName;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();

    document.body.removeChild(downloadAnchor);
    URL.revokeObjectURL(downloadAnchor.href);
    updateRegistryLog(`Saved securely onto device: ${fileName}`);
}

function copyLogs() {
    console.log("Registry log panel has been removed.");
}

// Tab Switching Controller
const tabMetadata = document.getElementById('tab-metadata');
const tabCloaker = document.getElementById('tab-cloaker');

tabMetadata.addEventListener('click', () => {
    activeMode = 'metadata';
    tabMetadata.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-white text-gray-900 transition-all duration-200";
    tabCloaker.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-transparent text-white hover:text-gray-200 transition-all duration-200";
    processBtn.innerHTML = '⚡ Begin Metadata Clean';
    if (cloakerSettings) cloakerSettings.classList.add('hidden');
    updateRegistryLog("Switched workspace focus to: Metadata Engine");
});

tabCloaker.addEventListener('click', () => {
    activeMode = 'cloaker';
    tabCloaker.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-white text-gray-900 transition-all duration-200";
    tabMetadata.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-transparent text-white hover:text-gray-200 transition-all duration-200";
    processBtn.innerHTML = '⚡ Begin Cloaking';
    if (cloakerSettings) cloakerSettings.classList.remove('hidden');
    updateRegistryLog("Switched workspace focus to: Fawkes Cloaker");
});
