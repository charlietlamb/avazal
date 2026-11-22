import { expect, test } from "bun:test";
import { progressBody } from "./upload-progress";

const drain = async (stream: ReadableStream<Uint8Array>) => {
  const reader = stream.getReader();
  let bytes = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    bytes += next.value.byteLength;
  }
  return bytes;
};

test("streams every byte and reports rising progress that ends at 1", async () => {
  const reports: number[] = [];
  const body = new Uint8Array(3 * 1024 * 1024).buffer;
  const sent = await drain(
    progressBody(body, (fraction) => reports.push(fraction))
  );
  expect(sent).toBe(body.byteLength);
  expect(reports.at(-1)).toBe(1);
  expect(reports).toEqual([...reports].sort((a, b) => a - b));
  expect(reports.length).toBeGreaterThan(5);
});

test("a body smaller than one chunk reports once, at 1", async () => {
  const reports: number[] = [];
  await drain(progressBody(new Uint8Array(10).buffer, (f) => reports.push(f)));
  expect(reports).toEqual([1]);
});
