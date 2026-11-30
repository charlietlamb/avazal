import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const tick = fileURLToPath(new URL("tick.sh", import.meta.url));
const posts: string[] = [];
const hook = Bun.serve({
  port: 0,
  fetch: (request) => {
    posts.push(request.method);
    return new Response("{}");
  },
});
let cache = "";

const state = (name: string) => join(cache, "main-watch", name);

const deployWeb = ({
  webChanged,
  quietFor,
}: {
  webChanged: boolean;
  quietFor: number;
}) =>
  Bun.spawn(
    [
      "bash",
      "-c",
      `source "${tick}"
       log() { :; }; notify() { :; }
       known_revision() { :; }
       changed_paths() { ${webChanged ? "echo apps/web/src/app.tsx" : ":"}; }
       target=new
       echo "new $(($(date +%s) - ${quietFor}))" >"$state/main-seen"
       deploy_web`,
    ],
    { env: { ...process.env, AVAZAL_CACHE_DIR: cache } }
  ).exited;

beforeEach(async () => {
  cache = mkdtempSync(join(tmpdir(), "main-watch-"));
  await deployWeb({ webChanged: false, quietFor: 0 });
  writeFileSync(state("web-deployed"), "old\n");
  posts.length = 0;
});

afterEach(() => rmSync(cache, { recursive: true, force: true }));

afterAll(() => hook.stop());

describe("deploy_web", () => {
  test("does nothing until the deploy hook is configured", async () => {
    await deployWeb({ webChanged: true, quietFor: 3600 });
    expect(posts).toEqual([]);
  });

  describe("with a deploy hook", () => {
    beforeEach(() => writeFileSync(state("vercel-deploy-hook"), hook.url.href));

    test("waits for main to be quiet, then posts once", async () => {
      await deployWeb({ webChanged: true, quietFor: 60 });
      expect(posts).toEqual([]);
      await deployWeb({ webChanged: true, quietFor: 901 });
      await deployWeb({ webChanged: true, quietFor: 901 });
      expect(posts).toEqual(["POST"]);
      expect(readFileSync(state("web-deployed"), "utf8").trim()).toBe("new");
    });

    test("skips commits that leave web paths alone", async () => {
      await deployWeb({ webChanged: false, quietFor: 901 });
      expect(posts).toEqual([]);
    });

    test("marks a failed hook and does not retry it on the same commit", async () => {
      writeFileSync(state("vercel-deploy-hook"), "http://127.0.0.1:9/hook");
      await deployWeb({ webChanged: true, quietFor: 901 });
      expect(readFileSync(state("failed-web"), "utf8").trim()).toBe("new");
      writeFileSync(state("vercel-deploy-hook"), hook.url.href);
      await deployWeb({ webChanged: true, quietFor: 901 });
      expect(posts).toEqual([]);
    });
  });
});
