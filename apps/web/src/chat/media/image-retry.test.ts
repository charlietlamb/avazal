import { describe, expect, test } from "bun:test";
import { retryImageOnError } from "@/chat/media/image-retry";

const fakeImage = () =>
  Object.assign(new EventTarget(), { src: "" }) as unknown as HTMLImageElement;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe("retryImageOnError", () => {
  test("reloads a failed file image with a new attempt after a pause", async () => {
    const image = fakeImage();
    retryImageOnError(image, "/v1/files/F1?variant=thumb");
    image.dispatchEvent(new Event("error"));
    expect(image.src).toBe("");
    await wait(450);
    expect(image.src).toBe("/v1/files/F1?variant=thumb&retry=1");
  });

  test("leaves other hosts alone and stops when destroyed", async () => {
    const outside = fakeImage();
    retryImageOnError(outside, "https://example.com/a.png");
    outside.dispatchEvent(new Event("error"));
    const stopped = fakeImage();
    retryImageOnError(stopped, "/v1/files/F2?variant=thumb")();
    stopped.dispatchEvent(new Event("error"));
    await wait(450);
    expect([outside.src, stopped.src]).toEqual(["", ""]);
  });
});
