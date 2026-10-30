/**
 * Utility to compress and resize evidence photos client-side
 * Ensures mobile camera captures (which can be 10MB - 30MB)
 * are optimized to ~200KB - 500KB JPEG with crisp quality,
 * correct orientation, and fast upload speed.
 */

export async function compressImage(file, options = {}) {
    const {
        maxWidth = 1920,
        maxHeight = 1920,
        quality = 0.82,
        mimeType = 'image/jpeg'
    } = options;

    if (!file) return null;

    // Check if file is an image
    if (file.type && !file.type.startsWith('image/')) {
        throw new Error('File yang dipilih bukan gambar');
    }

    try {
        let bitmap = null;
        // 1. Try createImageBitmap with automatic EXIF orientation support
        if (typeof window !== 'undefined' && 'createImageBitmap' in window) {
            try {
                bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
            } catch (e) {
                // If options fail, try without options
                try {
                    bitmap = await createImageBitmap(file);
                } catch (e2) {
                    bitmap = null;
                }
            }
        }

        let sourceWidth, sourceHeight, drawFn;

        if (bitmap) {
            sourceWidth = bitmap.width;
            sourceHeight = bitmap.height;
            drawFn = (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h);
        } else {
            // Fallback using HTMLImageElement
            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
                reader.readAsDataURL(file);
            });

            const img = await new Promise((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = () => reject(new Error('Gagal memuat gambar'));
                image.src = dataUrl;
            });

            sourceWidth = img.naturalWidth || img.width;
            sourceHeight = img.naturalHeight || img.height;
            drawFn = (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h);
        }

        // Calculate aspect-ratio scaling
        let targetWidth = sourceWidth;
        let targetHeight = sourceHeight;

        if (targetWidth > maxWidth || targetHeight > maxHeight) {
            if (targetWidth / targetHeight > maxWidth / maxHeight) {
                targetHeight = Math.round((targetHeight * maxWidth) / targetWidth);
                targetWidth = maxWidth;
            } else {
                targetWidth = Math.round((targetWidth * maxHeight) / targetHeight);
                targetHeight = maxHeight;
            }
        }

        // Render to Canvas
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
            throw new Error('Canvas context tidak tersedia');
        }

        // Fill background white in case of alpha transparency
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        // Draw image
        drawFn(ctx, targetWidth, targetHeight);

        // Clean up bitmap
        if (bitmap && typeof bitmap.close === 'function') {
            bitmap.close();
        }

        // Convert to Blob
        const blob = await new Promise((resolve, reject) => {
            canvas.toBlob((b) => {
                if (b) resolve(b);
                else reject(new Error('Gagal mengompres gambar'));
            }, mimeType, quality);
        });

        // Determine nice clean filename
        const originalName = file.name || 'evidence';
        const baseName = originalName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
        const compressedFile = new File([blob], `${baseName}.jpg`, {
            type: mimeType,
            lastModified: Date.now()
        });

        return {
            file: compressedFile,
            previewUrl: URL.createObjectURL(blob),
            originalSize: file.size,
            compressedSize: compressedFile.size
        };
    } catch (err) {
        console.error('Error during image compression:', err);
        // Fallback: If compression fails for any unexpected reason, return original file
        return {
            file,
            previewUrl: URL.createObjectURL(file),
            originalSize: file.size,
            compressedSize: file.size
        };
    }
}

