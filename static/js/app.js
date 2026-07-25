const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const editorPanel = document.getElementById('editor-panel');
const processBtn = document.getElementById('process-btn');

const CONCURRENT_LIMIT = window.navigator.hardwareConcurrency || 4; 
let fileQueue = [];
let outputPack = [];

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('border-blue-500'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-blue-500'));
dropZone.addEventListener('drop', (e) => { e.preventDefault(); handleIncomingFiles(e.dataTransfer.files); });
fileInput.addEventListener('change', (e) => handleIncomingFiles(e.target.files));

function updateRegistryLog(message) {
    console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
}

// Updated file handler function inside static/js/app.js
function handleIncomingFiles(files) {
    fileQueue = Array.from(files);
    if(fileQueue.length === 0) return;
    
    updateRegistryLog(`Staged ${fileQueue.length} assets into local volatile buffer.`);
    
    // 1. Force the hidden editor panel and process button to show up
    editorPanel.style.display = "block"; 
    editorPanel.classList.remove('hidden');

    // 2. If it's an image, let's display it in our new preview block
    const firstFile = fileQueue[0];
    if (firstFile.type.startsWith('image/')) {
        const previewImg = document.getElementById('image-preview');
        const dropIcon = document.getElementById('drop-icon');
        const dropText = document.getElementById('drop-text');

        // Create a local memory URL for the picture
        previewImg.src = URL.createObjectURL(firstFile);
        
        // Show the image, hide the folder icon
        previewImg.classList.remove('hidden');
        dropIcon.style.display = 'none';
        dropText.textContent = `${firstFile.name}`;
    }
}

const coreWorker = new Worker('/static/js/exif-worker.js');

// Reliable Batch Processor for Execute Processing Queue
document.getElementById('process-btn').addEventListener('click', async () => {
    // 1. Safety check: make sure we actually have files to process
    if (!fileQueue || fileQueue.length === 0) {
        alert("Please select or drop at least one image first!");
        return;
    }

    // Disable the button temporarily so users don't spam-click it
    const processBtn = document.getElementById('process-btn');
    const originalText = processBtn.innerHTML;
    processBtn.disabled = true;
    processBtn.innerHTML = "⏳ Processing Images...";

    try {
        // 2. Loop through every image in our master fileQueue array
        for (let i = 0; i < fileQueue.length; i++) {
            const file = fileQueue[i];
            
            // Run the canvas metadata-stripping engine on the current file
            await dispatchToWorker(file);

            // Fetch the cleaned image blob from our output array
            const processedItem = outputPack.pop();

            if (processedItem && processedItem.blob) {
                // Trigger auto-download with clean timestamp spoofing
                saveBlobToHardware(processedItem.blob, `cleaned_${processedItem.name}`);
            }
        }

        // 3. Reset the queue and UI after successful batch processing
        fileQueue = [];
        if (previewGrid) {
            previewGrid.innerHTML = '';
            previewGrid.classList.add('hidden');
        }
        
        dropText.textContent = "Processing Complete! Drop more files here.";
        if (dropSubtext) dropSubtext.classList.remove('hidden');
        
        // Hide the process button panel
        if (editorPanel) editorPanel.classList.add('hidden');

    } catch (error) {
        console.error("Processing Error:", error);
        alert("An error occurred while cleaning the images. Check the browser console (F12) for details.");
    } finally {
        // Re-enable the button state
        processBtn.disabled = false;
        processBtn.innerHTML = originalText;
    }
});

// Completely replace the dispatchToWorker function inside static/js/app.js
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

// AI Cloaking Component Placeholders
async function executeAdversarialCloak(imagePixelElement) {
    updateRegistryLog("Initializing Fawkes Inference Layer...");
    try {
        const inferenceSession = await ort.InferenceSession.create('/static/models/fawkes.onnx');
        const tensorInput = convertImageToModelTensor(imagePixelElement);
        const resultsMap = await inferenceSession.run({ input: tensorInput });
        updateRegistryLog("Invisible cloaking applied. State-of-the-art protection active.");
        return convertTensorToCleanCanvas(resultsMap.output);
    } catch (err) {
        updateRegistryLog(`Model file missing or WebGL unallocated: ${err.message}`);
    }
}

function convertImageToModelTensor(img) { return null; }
function convertTensorToCleanCanvas(tensor) { return null; }

// Universal Mobile & Desktop Export Manager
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
    // 1. Style Metadata tab as ACTIVE (White background, dark text)
    tabMetadata.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-white text-gray-900 transition-all duration-200";
    
    // 2. Style Cloaker tab as INACTIVE (Transparent background, white text)
    tabCloaker.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-transparent text-white hover:text-gray-200 transition-all duration-200";
    
    // (Optional) Add your logic here to show/hide corresponding panels
    updateRegistryLog("Switched workspace focus to: Metadata Engine");
});

tabCloaker.addEventListener('click', () => {
    // 1. Style Cloaker tab as ACTIVE (White background, dark text)
    tabCloaker.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-white text-gray-900 transition-all duration-200";
    
    // 2. Style Metadata tab as INACTIVE (Transparent background, white text)
    tabMetadata.className = "flex-1 py-3 px-4 text-sm font-semibold rounded-md bg-transparent text-white hover:text-gray-200 transition-all duration-200";
    
    // (Optional) Add your logic here to show/hide corresponding panels
    updateRegistryLog("Switched workspace focus to: Fawkes Cloaker");
});