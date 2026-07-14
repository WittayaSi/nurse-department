/**
 * Image compression and validation utilities for profile uploads.
 */

interface CompressOptions {
    maxSizeMB?: number;
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
}

/**
 * Validates the image file size and compresses it using an HTML5 canvas.
 * Returns a Promise that resolves to a base64 Data URL string of the compressed JPEG.
 */
export function validateAndCompressImage(
    file: File,
    options: CompressOptions = {}
): Promise<string> {
    const {
        maxSizeMB = 5,
        maxWidth = 300,
        maxHeight = 300,
        quality = 0.7
    } = options;

    return new Promise((resolve, reject) => {
        // 1. Validate File Size (Maximum 5 MB by default)
        const maxSizeBytes = maxSizeMB * 1024 * 1024;
        if (file.size > maxSizeBytes) {
            return reject(new Error(`ขนาดไฟล์รูปภาพห้ามเกิน ${maxSizeMB} MB`));
        }

        // 2. Compress and Resize using Canvas
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);

        img.onload = () => {
            // Clean up the object URL to release memory
            URL.revokeObjectURL(objectUrl);

            let width = img.width;
            let height = img.height;

            // Calculate new dimensions while maintaining aspect ratio
            if (width > maxWidth || height > maxHeight) {
                const ratio = Math.min(maxWidth / width, maxHeight / height);
                width = Math.round(width * ratio);
                height = Math.round(height * ratio);
            }

            // Create canvas and draw the resized image
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return reject(new Error('ไม่สามารถสร้าง canvas context สำหรับบีบอัดรูปภาพได้'));
            }

            // Optional: Draw a white background (since we export to JPEG which does not support transparency)
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);

            ctx.drawImage(img, 0, 0, width, height);

            // Export to compressed JPEG base64 Data URL
            try {
                const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
                resolve(compressedBase64);
            } catch (err) {
                reject(new Error('เกิดข้อผิดพลาดขณะแปลงข้อมูลรูปภาพ'));
            }
        };

        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง หรือไม่สามารถเปิดไฟล์รูปภาพนี้ได้'));
        };

        img.src = objectUrl;
    });
}
