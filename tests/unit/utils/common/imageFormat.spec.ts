import { sniffImageMimeType } from '../../../../src/utils/common/imageFormat';

const DEFAULT_DIMENSION = 128;

function buildPngBuffer(width = DEFAULT_DIMENSION, height = DEFAULT_DIMENSION): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunkLength = Buffer.alloc(4);
  chunkLength.writeUInt32BE(13);
  const widthBuffer = Buffer.alloc(4);
  widthBuffer.writeUInt32BE(width);
  const heightBuffer = Buffer.alloc(4);
  heightBuffer.writeUInt32BE(height);
  return Buffer.concat([signature, chunkLength, Buffer.from('IHDR', 'ascii'), widthBuffer, heightBuffer, Buffer.alloc(9)]);
}

function riffHeader(): Buffer {
  return Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.alloc(4), Buffer.from('WEBP', 'ascii')]);
}

function buildWebpVp8xBuffer(width = DEFAULT_DIMENSION, height = DEFAULT_DIMENSION): Buffer {
  const widthMinusOne = Buffer.alloc(3);
  widthMinusOne.writeUIntLE(width - 1, 0, 3);
  const heightMinusOne = Buffer.alloc(3);
  heightMinusOne.writeUIntLE(height - 1, 0, 3);
  return Buffer.concat([
    riffHeader(),
    Buffer.from('VP8X', 'ascii'),
    Buffer.alloc(4),
    Buffer.from([0x00]),
    Buffer.alloc(3),
    widthMinusOne,
    heightMinusOne,
  ]);
}

function buildWebpVp8lBuffer(width = DEFAULT_DIMENSION, height = DEFAULT_DIMENSION): Buffer {
  const packed = Buffer.alloc(4);
  packed.writeUInt32LE(((width - 1) | ((height - 1) << 14)) >>> 0);
  return Buffer.concat([riffHeader(), Buffer.from('VP8L', 'ascii'), Buffer.alloc(4), Buffer.from([0x2f]), packed]);
}

function buildWebpVp8Buffer(width = DEFAULT_DIMENSION, height = DEFAULT_DIMENSION): Buffer {
  const widthBuffer = Buffer.alloc(2);
  widthBuffer.writeUInt16LE(width);
  const heightBuffer = Buffer.alloc(2);
  heightBuffer.writeUInt16LE(height);
  return Buffer.concat([
    riffHeader(),
    Buffer.from('VP8 ', 'ascii'),
    Buffer.alloc(4),
    Buffer.alloc(3),
    Buffer.from([0x9d, 0x01, 0x2a]),
    widthBuffer,
    heightBuffer,
  ]);
}

function asOffsetView(source: Uint8Array, padding = 7): Uint8Array {
  const backing = new Uint8Array(padding + source.length + padding);
  backing.fill(0xff);
  backing.set(source, padding);
  return backing.subarray(padding, padding + source.length);
}

describe('sniffImageMimeType', () => {
  describe('supported formats', () => {
    it('recognizes a valid PNG', () => {
      expect(sniffImageMimeType(buildPngBuffer())).toBe('image/png');
    });

    it('recognizes a valid WebP (VP8X extended)', () => {
      expect(sniffImageMimeType(buildWebpVp8xBuffer())).toBe('image/webp');
    });

    it('recognizes a valid WebP (VP8L lossless)', () => {
      expect(sniffImageMimeType(buildWebpVp8lBuffer())).toBe('image/webp');
    });

    it('recognizes a valid WebP (VP8 lossy)', () => {
      expect(sniffImageMimeType(buildWebpVp8Buffer())).toBe('image/webp');
    });
  });

  describe('dimension independence', () => {
    it.each([
      ['a larger square image', 256, 256],
      ['a wide non-square image', 1024, 64],
      ['a tall non-square image', 64, 1024],
      ['a single-pixel image', 1, 1],
      ['a very large image', 16384, 16384],
    ])('recognizes %s, in both formats - the format is sniffed without regard to dimensions', (_label, width, height) => {
      expect(sniffImageMimeType(buildPngBuffer(width, height))).toBe('image/png');
      expect(sniffImageMimeType(buildWebpVp8xBuffer(width, height))).toBe('image/webp');
    });
  });

  describe('binary input representations', () => {
    it.each([
      ['PNG', buildPngBuffer(), 'image/png'],
      ['WebP', buildWebpVp8xBuffer(), 'image/webp'],
    ])('accepts a Node Buffer holding a %s, without conversion', (_label, buffer, expected) => {
      expect(Buffer.isBuffer(buffer)).toBe(true);
      expect(sniffImageMimeType(buffer)).toBe(expected);
    });

    it.each([
      ['PNG', buildPngBuffer(), 'image/png'],
      ['WebP', buildWebpVp8xBuffer(), 'image/webp'],
    ])('accepts a plain Uint8Array holding a %s, as a browser would pass it', (_label, buffer, expected) => {
      const bytes = new Uint8Array(buffer);

      expect(Buffer.isBuffer(bytes)).toBe(false);
      expect(sniffImageMimeType(bytes)).toBe(expected);
    });

    it.each([
      ['PNG', buildPngBuffer(), 'image/png'],
      ['WebP', buildWebpVp8xBuffer(), 'image/webp'],
    ])('reads a %s from a view with a non-zero byteOffset, not from the start of its ArrayBuffer', (_label, buffer, expected) => {
      const view = asOffsetView(new Uint8Array(buffer));

      expect(view.byteOffset).toBeGreaterThan(0);
      expect(sniffImageMimeType(view)).toBe(expected);
    });

    it('rejects a view whose surrounding ArrayBuffer happens to contain a valid image', () => {
      const backing = new Uint8Array(buildPngBuffer());

      expect(sniffImageMimeType(backing.subarray(1))).toBeUndefined();
    });
  });

  describe('unsupported and malformed input', () => {
    it('returns undefined for bytes that are neither PNG nor WebP', () => {
      expect(sniffImageMimeType(Buffer.from('not an image, just some bytes that happen to be long enough'))).toBeUndefined();
    });

    it('returns undefined for a JPEG, which is not a supported thumbnail format', () => {
      const jpegSoiAndApp0 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01]);

      expect(sniffImageMimeType(jpegSoiAndApp0)).toBeUndefined();
    });

    it('returns undefined for an SVG, which is text a browser would otherwise execute', () => {
      expect(sniffImageMimeType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeUndefined();
    });

    it('returns undefined for an empty buffer', () => {
      expect(sniffImageMimeType(new Uint8Array(0))).toBeUndefined();
    });

    it('returns undefined for a truncated PNG signature', () => {
      expect(sniffImageMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBeUndefined();
    });

    it('returns undefined for a PNG signature with one byte altered', () => {
      const corrupted = buildPngBuffer();
      corrupted[3] = 0x00;

      expect(sniffImageMimeType(corrupted)).toBeUndefined();
    });

    it('returns undefined for a RIFF container that is not a WEBP (e.g. a WAV file)', () => {
      const riffWave = Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.alloc(4), Buffer.from('WAVE', 'ascii'), Buffer.alloc(16)]);

      expect(sniffImageMimeType(riffWave)).toBeUndefined();
    });

    it('returns undefined for a RIFF/WEBP container whose first chunk is not a VP8 bitstream', () => {
      const riffWebpAnim = Buffer.concat([riffHeader(), Buffer.from('ANIM', 'ascii'), Buffer.alloc(16)]);

      expect(sniffImageMimeType(riffWebpAnim)).toBeUndefined();
    });

    it('returns undefined for a RIFF/WEBP header truncated before its first chunk FourCC', () => {
      expect(sniffImageMimeType(Buffer.concat([riffHeader(), Buffer.from('VP', 'ascii')]))).toBeUndefined();
    });

    it('returns undefined when a FourCC byte has its high bit set, which an ascii decode would have masked away', () => {
      const highBitRiff = Buffer.concat([
        Buffer.from([0xd2, 0xc9, 0xc6, 0xc6]),
        Buffer.alloc(4),
        Buffer.from('WEBP', 'ascii'),
        Buffer.from('VP8X', 'ascii'),
      ]);

      expect(highBitRiff.toString('ascii', 0, 4)).toBe('RIFF');
      expect(sniffImageMimeType(highBitRiff)).toBeUndefined();
    });
  });
});
