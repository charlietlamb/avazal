import { join } from "node:path";

type Mode = "ok" | "down" | "corrupt" | "stall";

const root = process.argv[2] ?? "";
const port = Number(process.argv[3] ?? 8765);
const HALF = 2;
const BYTE_MAX = 255;

let release = "";
let mode: Mode = "ok";
const served = new Map<string, number>();

const count = (path: string) => served.set(path, (served.get(path) ?? 0) + 1);

const corrupt = async (path: string) => {
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
  const middle = Math.floor(bytes.length / HALF);
  bytes[middle] = BYTE_MAX - (bytes[middle] ?? 0);
  return new Response(bytes);
};

const stall = async (path: string) => {
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
  return new Response(
    new ReadableStream({
      start: (controller) =>
        controller.enqueue(bytes.subarray(0, bytes.length / HALF)),
    }),
    { headers: { "content-length": String(bytes.length) } }
  );
};

const control = async (request: Request) => {
  if (request.method === "POST") {
    const next = (await request.json()) as { release?: string; mode?: Mode };
    release = next.release ?? release;
    mode = next.mode ?? "ok";
    served.clear();
  }
  return Response.json({ release, mode, served: Object.fromEntries(served) });
};

const serve = (pathname: string) => {
  const path = join(root, release, decodeURIComponent(pathname));
  const file = Bun.file(path);
  count(pathname);
  if (mode === "down") {
    return new Response("unavailable", { status: 503 });
  }
  if (pathname.endsWith(".zip") && mode === "corrupt") {
    return corrupt(path);
  }
  if (pathname.endsWith(".zip") && mode === "stall") {
    return stall(path);
  }
  return file
    .exists()
    .then((exists) =>
      exists ? new Response(file) : new Response("missing", { status: 404 })
    );
};

Bun.serve({
  hostname: "127.0.0.1",
  port,
  idleTimeout: 0,
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    process.stdout.write(`${mode} ${release}${pathname}\n`);
    return pathname === "/__feed" ? control(request) : serve(pathname);
  },
});
process.stdout.write(`update feed on ${port} serving ${root}\n`);
