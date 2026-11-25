import { afterEach, expect, test } from "bun:test";
import { directUpload, isChatUpload } from "./direct-upload";

const PATH = "/v1/chat/workspaces/chws_1/files";

const servers: ReturnType<typeof Bun.serve>[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.stop(true);
  }
});

const slack = (status: number) => {
  const received: number[] = [];
  const server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      received.push((await request.arrayBuffer()).byteLength);
      return new Response("OK", { status });
    },
  });
  servers.push(server);
  return { received, url: `http://127.0.0.1:${server.port}/upload` };
};

const encode = async (form: FormData) => {
  const request = new Request("http://x", { method: "POST", body: form });
  const contentType = request.headers.get("content-type");
  return { body: await request.arrayBuffer(), contentType };
};

const formWith = (bytes: number, extra?: [string, string]) => {
  const form = new FormData();
  form.append(
    "file",
    new File([new Uint8Array(bytes)], "clip.mov", { type: "video/quicktime" })
  );
  if (extra) {
    form.append(...extra);
  }
  return form;
};

test("matches only chat file uploads", () => {
  expect(isChatUpload("POST", PATH)).toBe(true);
  expect(isChatUpload("GET", PATH)).toBe(false);
  expect(isChatUpload("POST", `${PATH}/target`)).toBe(false);
});

test("sends the file to Slack's upload URL and answers like the API", async () => {
  const target = slack(200);
  const asked: string[] = [];
  const progress: number[] = [];
  const response = await directUpload({
    api: (path, json) => {
      asked.push(`${path} ${json}`);
      return Promise.resolve(
        Response.json({ fileId: "F123", uploadUrl: target.url })
      );
    },
    ...(await encode(formWith(2 * 1024 * 1024))),
    onProgress: (fraction) => progress.push(fraction),
    pathname: PATH,
  });
  expect(response?.status).toBe(201);
  expect(await response?.json()).toEqual({
    fileId: "F123",
    name: "clip.mov",
    mimeType: "video/quicktime",
    size: 2 * 1024 * 1024,
  });
  expect(asked).toEqual([`${PATH}/target {"name":"clip.mov","size":2097152}`]);
  expect(target.received).toEqual([2 * 1024 * 1024]);
  expect(progress.at(-1)).toBe(1);
});

test("leaves the upload to the API when the workspace has no direct target", async () => {
  const response = await directUpload({
    api: () => Promise.resolve(new Response(null, { status: 404 })),
    ...(await encode(formWith(10))),
    onProgress: () => undefined,
    pathname: PATH,
  });
  expect(response).toBeNull();
});

test("leaves snippets to the API", async () => {
  let asked = false;
  const response = await directUpload({
    api: () => {
      asked = true;
      return Promise.resolve(new Response(null, { status: 500 }));
    },
    ...(await encode(formWith(10, ["snippetType", "javascript"]))),
    onProgress: () => undefined,
    pathname: PATH,
  });
  expect(response).toBeNull();
  expect(asked).toBe(false);
});

test("a refused Slack upload comes back as a chat rejection", async () => {
  const target = slack(500);
  const response = await directUpload({
    api: () =>
      Promise.resolve(Response.json({ fileId: "F9", uploadUrl: target.url })),
    ...(await encode(formWith(10))),
    onProgress: () => undefined,
    pathname: PATH,
  });
  expect(response?.status).toBe(400);
  expect(await response?.json()).toEqual({
    _tag: "ChatRejected",
    reason: "Slack didn't accept the upload. Try again",
  });
});
