import { afterAll, describe, expect, test } from "bun:test";
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { Effect, Either } from "effect";
import { isPublicAddress } from "../../src/domain/pages/remote-image";
import { makeRemoteImages } from "../../src/services/media/remote-images";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

const server: ReturnType<typeof Bun.serve> = Bun.serve({
  port: 0,
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/a.png") {
      return new Response(PNG, { headers: { "content-type": "image/png" } });
    }
    if (pathname === "/page") {
      return new Response("<p>hi</p>", {
        headers: { "content-type": "text/html" },
      });
    }
    if (pathname === "/svg") {
      return new Response("<svg/>", {
        headers: { "content-type": "image/svg+xml" },
      });
    }
    if (pathname === "/huge") {
      return new Response(new Uint8Array(6 * 1024 * 1024), {
        headers: { "content-type": "image/png" },
      });
    }
    if (pathname === "/hop") {
      return Response.redirect("/a.png", 302);
    }
    if (pathname === "/inside") {
      return Response.redirect(`http://inside.test:${server.port}/a.png`, 302);
    }
    return new Response("missing", { status: 404 });
  },
});

const trickled: IncomingMessage[] = [];
const trickle = createServer((request, response) => {
  trickled.push(request);
  response.writeHead(200, { "content-type": "image/png" });
  response.write(PNG);
});
trickle.listen(0);
const tricklePort = () => (trickle.address() as AddressInfo).port;

afterAll(() => {
  server.stop(true);
  trickle.closeAllConnections();
  trickle.close();
});

const ADDRESSES: Record<string, readonly string[]> = {
  localhost: ["127.0.0.1"],
  "rebind.test": ["127.0.0.1"],
  "inside.test": ["10.0.0.5"],
  "mixed.test": ["127.0.0.1", "10.0.0.5"],
};

const images = makeRemoteImages({
  allow: (address) => address === "127.0.0.1" || isPublicAddress(address),
  resolve: (hostname, done) => done(null, ADDRESSES[hostname] ?? []),
});

const fetchImage = (path: string, host = "localhost") =>
  Effect.runPromise(
    Effect.either(images.fetch(`http://${host}:${server.port}${path}`))
  );

describe("isPublicAddress", () => {
  test("rejects loopback, private, link-local and mapped addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.20.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "64:ff9b::7f00:1",
      "64:ff9b::10.0.0.1",
      "64:ff9b:0:0:0:0:a9fe:a9fe",
      "64:ff9b::1",
      "not-an-ip",
    ]) {
      expect(isPublicAddress(address)).toBe(false);
    }
  });

  test("accepts public addresses", () => {
    expect(isPublicAddress("93.184.216.34")).toBe(true);
    expect(isPublicAddress("2606:4700::1111")).toBe(true);
  });

  test("accepts NAT64 and mapped forms of public addresses", () => {
    expect(isPublicAddress("64:ff9b::12ac:9904")).toBe(true);
    expect(isPublicAddress("64:ff9b::18.172.153.4")).toBe(true);
    expect(isPublicAddress("64:ff9b:0:0:0:0:12ac:9904")).toBe(true);
    expect(isPublicAddress("::ffff:93.184.216.34")).toBe(true);
  });
});

describe("RemoteImages", () => {
  test("serves an image from a public host", async () => {
    const result = await fetchImage("/a.png");
    expect(Either.getOrThrow(result)).toEqual({
      bytes: PNG,
      contentType: "image/png",
    });
  });

  test("follows a redirect to a public host", async () => {
    expect(Either.isRight(await fetchImage("/hop"))).toBe(true);
  });

  test("connects to the address it checked, not a fresh lookup", async () => {
    expect(Either.isRight(await fetchImage("/a.png", "rebind.test"))).toBe(
      true
    );
  });

  test("refuses hosts that resolve to private addresses", async () => {
    for (const host of ["inside.test", "mixed.test", "unknown.test"]) {
      expect(Either.isLeft(await fetchImage("/a.png", host))).toBe(true);
    }
  });

  test("refuses private ip literals", async () => {
    const strict = makeRemoteImages();
    const result = await Effect.runPromise(
      Effect.either(strict.fetch(`http://127.0.0.1:${server.port}/a.png`))
    );
    expect(Either.isLeft(result)).toBe(true);
  });

  test("refuses a redirect into the private network", async () => {
    expect(Either.isLeft(await fetchImage("/inside"))).toBe(true);
  });

  test("refuses non-images, svg, oversized bodies and errors", async () => {
    for (const path of ["/page", "/svg", "/huge", "/nope"]) {
      expect(Either.isLeft(await fetchImage(path))).toBe(true);
    }
  });

  test("closes the connection when a slow body is interrupted", async () => {
    const result = await Effect.runPromise(
      images
        .fetch(`http://localhost:${tricklePort()}/slow.png`)
        .pipe(Effect.timeout("200 millis"), Effect.either)
    );
    expect(Either.isLeft(result)).toBe(true);
    const [request] = trickled;
    if (request === undefined) {
      throw new Error("trickle server saw no request");
    }
    if (!request.socket.destroyed) {
      await once(request.socket, "close");
    }
    expect(request.socket.destroyed).toBe(true);
  });

  test("refuses non-http urls", async () => {
    const result = await Effect.runPromise(
      Effect.either(images.fetch("file:///etc/passwd"))
    );
    expect(Either.isLeft(result)).toBe(true);
  });
});
