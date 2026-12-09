import { expect, spyOn, test } from "bun:test";
import { coverAnimation } from "@avazal/ui/lib/graphics/dot-source";

test("reports an HTTP failure before decoding a dither image", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("not an image", { status: 404 })
  );
  try {
    await expect(
      coverAnimation("/missing.gif", new AbortController().signal)
    ).rejects.toMatchObject({
      name: "DitherImageUnavailable",
      status: 404,
    });
  } finally {
    fetch.mockRestore();
  }
});

test("closes the decoder if the background changes during the first decode", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(new Blob([], { type: "image/gif" }))
  );
  const previous = Object.getOwnPropertyDescriptor(globalThis, "ImageDecoder");
  const decoding = Promise.withResolvers<void>();
  const decoded = Promise.withResolvers<{ image: { close: () => void } }>();
  let decoderCloses = 0;
  let frameCloses = 0;
  class Decoder {
    readonly tracks = { ready: Promise.resolve() };

    decode() {
      decoding.resolve();
      return decoded.promise;
    }

    close() {
      decoderCloses += 1;
    }
  }
  Object.defineProperty(globalThis, "ImageDecoder", {
    configurable: true,
    value: Decoder,
  });
  try {
    const controller = new AbortController();
    const load = coverAnimation("/background.gif", controller.signal);
    await decoding.promise;
    controller.abort();
    expect(decoderCloses).toBe(1);
    decoded.resolve({
      image: {
        close: () => {
          frameCloses += 1;
        },
      },
    });
    await expect(load).rejects.toHaveProperty("name", "AbortError");
    expect(frameCloses).toBe(1);
    expect(decoderCloses).toBe(1);
  } finally {
    fetch.mockRestore();
    if (previous === undefined) {
      Reflect.deleteProperty(globalThis, "ImageDecoder");
    } else {
      Object.defineProperty(globalThis, "ImageDecoder", previous);
    }
  }
});
