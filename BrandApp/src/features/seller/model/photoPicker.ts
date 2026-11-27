import { launchImageLibrary } from 'react-native-image-picker';

import { LIMITS } from './productForm';

/**
 * Picks product photos from the library, resized and JPEG-compressed on the device, returned as
 * data URIs. Until the backend exists they are stored in the ENCRYPTED local database (so they are
 * protected at rest like everything else); the backend phase swaps this for uploads to object storage.
 */
export type PickResult =
  | { status: 'picked'; images: string[] }
  | { status: 'cancelled' }
  | { status: 'error'; reason: 'too_large' | 'failed' };

export async function pickProductPhotos(remaining: number): Promise<PickResult> {
  if (remaining <= 0) return { status: 'cancelled' };
  const response = await launchImageLibrary({
    mediaType: 'photo',
    selectionLimit: remaining,
    // Small enough for the encrypted DB rows used until S3 uploads exist (Phase 8 audit H5).
    maxWidth: 900,
    maxHeight: 1200,
    quality: 0.6,
    includeBase64: true,
    assetRepresentationMode: 'compatible', // HEIC → JPEG
  });
  if (response.didCancel) return { status: 'cancelled' };
  if (response.errorCode) return { status: 'error', reason: 'failed' };
  const images = (response.assets ?? [])
    .filter(asset => asset.base64)
    .map(
      asset =>
        `data:${asset.type === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${asset.base64}`,
    );
  if (images.some(uri => uri.length > LIMITS.imageChars)) {
    return { status: 'error', reason: 'too_large' };
  }
  return images.length ? { status: 'picked', images } : { status: 'cancelled' };
}
