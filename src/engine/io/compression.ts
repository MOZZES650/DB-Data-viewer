import { Decompress as ZstdDecompress } from 'fzstd';

export function createZstdTransformStream(): TransformStream<Uint8Array, Uint8Array> {
  let decompressor: ZstdDecompress | null = null;
  return new TransformStream<Uint8Array, Uint8Array>({
    start(controller) {
      decompressor = new ZstdDecompress((outChunk) => {
        if (outChunk && outChunk.byteLength > 0) {
          controller.enqueue(outChunk.slice());
        }
      });
    },
    transform(chunk) {
      decompressor?.push(chunk, false);
    },
    flush() {
      decompressor?.push(new Uint8Array(0), true);
    },
  });
}

export function wrapCompressedFileStream(
  file: File
): { readable: ReadableStream<Uint8Array>; effectiveFileName: string; error?: string } {
  const lowerName = file.name.toLowerCase();
  const baseStream = file.stream();

  if (lowerName.endsWith('.zst')) {
    return {
      readable: baseStream.pipeThrough(createZstdTransformStream()),
      effectiveFileName: file.name.slice(0, -4),
    };
  }

  if (lowerName.endsWith('.gz')) {
    if (typeof DecompressionStream !== 'function') {
      return {
        readable: baseStream,
        effectiveFileName: file.name,
        error:
          'This browser does not support native gzip DecompressionStream. Please decompress the .gz file first.',
      };
    }
    return {
      readable: baseStream.pipeThrough(
        new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>
      ),
      effectiveFileName: file.name.slice(0, -3),
    };
  }

  return {
    readable: baseStream,
    effectiveFileName: file.name,
  };
}
