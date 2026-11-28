import 'server-only';
import { createReadStream } from 'node:fs';

export function createLibraryReadStream(
  filename: string,
  range?: { start: number; end: number },
  onComplete?: () => Promise<void>,
) {
  const source = createReadStream(filename, range);
  const iterator = source[Symbol.asyncIterator]();
  const expectedBytes = range ? range.end - range.start + 1 : null;
  let bytesRead = 0;
  let completed = false;

  async function complete() {
    if (!completed) {
      await onComplete?.();
      completed = true;
    }
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const result = await iterator.next();
        if (result.done) {
          await complete();
          controller.close();
        } else {
          bytesRead += result.value.byteLength;
          if (onComplete && expectedBytes === bytesRead) await complete();
          controller.enqueue(result.value);
        }
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      source.destroy();
      await iterator.return?.();
    },
  });
}
