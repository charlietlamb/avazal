const CHUNK_BYTES = 256 * 1024;
const STEP = 0.01;

export const progressBody = (
  body: ArrayBuffer,
  report: (fraction: number) => void
) => {
  const bytes = new Uint8Array(body);
  const total = bytes.byteLength;
  let sent = 0;
  let reported = 0;
  return new ReadableStream<Uint8Array>({
    pull: (controller) => {
      if (sent >= total) {
        controller.close();
        return;
      }
      const chunk = bytes.subarray(sent, sent + CHUNK_BYTES);
      sent += chunk.byteLength;
      controller.enqueue(chunk);
      const fraction = sent / total;
      if (fraction - reported >= STEP || fraction === 1) {
        reported = fraction;
        report(fraction);
      }
    },
  });
};
