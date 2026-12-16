/* ============================================
   LexiLearn — Cloudinary Helper
   ============================================
   Handles direct client-side upload to Cloudinary for media assets.
*/

/**
 * Upload fully formed blob/file to Cloudinary using unsigned preset.
 * @param {Blob|File} file - File or Blob to upload
 * @param {string} resourceType - 'video', 'image', 'auto'
 * @returns {Promise<{url: string, public_id: string, duration: number}>}
 */
export async function uploadToCloudinary(file, resourceType = 'video') {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary environment variables not configured. Please add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  const url = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;

  const response = await fetch(url, {
    method: 'POST',
    body: formData
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const msg = errorData.error?.message || `Cloudinary Upload Failed: ${response.status}`;
    throw new Error(msg);
  }

  const data = await response.json();
  return {
    url: data.secure_url,
    public_id: data.public_id,
    duration: data.duration || 0,
    format: data.format
  };
}

/**
 * Thêm transformation q_auto,f_auto vào URL phát video của Cloudinary
 * @param {string} url - URL video từ Cloudinary
 */
export function getOptimizedVideoUrl(url) {
  if (!url || typeof url !== 'string' || !url.includes('cloudinary.com')) return url;
  // Chèn q_auto,f_auto vào sau /upload/
  return url.replace('/upload/', '/upload/q_auto,f_auto/');
}

