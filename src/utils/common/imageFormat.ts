type ImageMimeType = 'image/png' | 'image/webp';

// eslint-disable-next-line @typescript-eslint/no-magic-numbers
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const RIFF_FOURCC_OFFSET = 0;
const WEBP_FOURCC_OFFSET = 8;
const WEBP_CHUNK_FOURCC_OFFSET = 12;
const WEBP_MIN_LENGTH = 16;

const WEBP_CHUNK_FOURCCS = ['VP8X', 'VP8L', 'VP8 '];

function matchesBytes(bytes: Uint8Array, offset: number, expected: readonly number[]): boolean {
  if (bytes.length < offset + expected.length) {
    return false;
  }
  return expected.every((value, index) => bytes[offset + index] === value);
}

function matchesAscii(bytes: Uint8Array, offset: number, tag: string): boolean {
  if (bytes.length < offset + tag.length) {
    return false;
  }
  for (let index = 0; index < tag.length; index++) {
    if (bytes[offset + index] !== tag.charCodeAt(index)) {
      return false;
    }
  }
  return true;
}

function isPng(bytes: Uint8Array): boolean {
  return matchesBytes(bytes, 0, PNG_SIGNATURE);
}

function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < WEBP_MIN_LENGTH) {
    return false;
  }
  if (!matchesAscii(bytes, RIFF_FOURCC_OFFSET, 'RIFF') || !matchesAscii(bytes, WEBP_FOURCC_OFFSET, 'WEBP')) {
    return false;
  }
  return WEBP_CHUNK_FOURCCS.some((fourCc) => matchesAscii(bytes, WEBP_CHUNK_FOURCC_OFFSET, fourCc));
}

function sniffImageMimeType(bytes: Uint8Array): ImageMimeType | undefined {
  if (isPng(bytes)) {
    return 'image/png';
  }
  return isWebp(bytes) ? 'image/webp' : undefined;
}

export { sniffImageMimeType };
export type { ImageMimeType };
