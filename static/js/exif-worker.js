// Import the piexif library directly into the worker thread
/*importScripts('https://cdnjs.cloudflare.com/ajax/libs/piexifjs/1.0.6/piexif.js');

self.onmessage = async function(e) {
    const { file, overrides } = e.data;
    
    // 1. Read the file as a FileReader data URL (base64 string)
    const reader = new FileReader();
    
    reader.onload = function(event) {
        const originalDataUrl = event.target.result;
        let logAccumulator = [];
        let cleanDataUrl = originalDataUrl;

        try {
            // 2. Cleanly strip the EXIF data using the piexif library
            cleanDataUrl = piexif.remove(originalDataUrl);
            logAccumulator.push("[SUCCESS] EXIF Metadata Segment cleanly removed from image structural headers.");
            
            // 3. Optional: Inject custom overrides if a name was provided
            if (overrides.author && overrides.author !== 'Anonymous') {
                const zeroth = {};
                zeroth[piexif.ImageIFD.Artist] = overrides.author;
                const exifObj = {"0th": zeroth};
                const exifBytes = piexif.dump(exifObj);
                cleanDataUrl = piexif.insert(exifBytes, cleanDataUrl);
                logAccumulator.push(`[MODIFIED] Metadata Owner updated to: ${overrides.author}`);
            }
        } catch (err) {
            logAccumulator.push(`[NOTE] No standard JPEG EXIF block found, or format handled natively: ${err.message}`);
        }

        // 4. Convert the clean data URL back into a standard binary Blob file
        const byteString = atob(cleanDataUrl.split(',')[1]);
        const mimeString = cleanDataUrl.split(',')[0].split(':')[1].split(';')[0];
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        
        for (let i = 0; i < byteString.length; i++) {
            ia[i] = byteString.charCodeAt(i);
        }
        
        const cleanBlob = new Blob([ab], { type: mimeString });

        // 5. Pass the flawless, uncorrupted image back to the main thread
        self.postMessage({
            filename: file.name,
            clearedMetaLog: logAccumulator.join('\n'),
            outputBlob: cleanBlob
        });
    };

    reader.readAsDataURL(file);
};
*/