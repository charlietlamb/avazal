import { expect, test } from "bun:test";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { DeviceReport } from "@avazal/schema/agents/devices";
import { Schema } from "effect";
import { makeDeviceRunner } from "./device-runner";
import { openFolders } from "./folders";
import { withRepo } from "./test-repo";

const cipher = {
  available: async () => true,
  encrypt: async (text: string) => Buffer.from(text),
  decrypt: async (data: Buffer) => data.toString(),
};
const session = {
  user: { id: "sam" },
  session: { activeOrganizationId: "org" },
};
const jar = {
  header: () => "better-auth.session_token=test-only",
  merge: () => undefined,
  clear: () => undefined,
  writing: () => false,
  flushed: () => Promise.resolve(),
};

test("registers shared folders without sending absolute paths", () =>
  withRepo(async (root) => {
    const folders = await openFolders(join(root, "settings.bin"), cipher);
    const id = await folders.device("org:sam");
    await folders.add("org:sam", root);
    const reported = Promise.withResolvers<unknown>();
    const server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: async (request) => {
        if (new URL(request.url).pathname.endsWith("get-session")) {
          return Response.json(session);
        }
        if (request.method === "PUT") {
          const report = await Schema.decodeUnknownPromise(DeviceReport)(
            await request.json()
          );
          reported.resolve(report);
          return Response.json({
            ...report,
            id,
            owner: { userId: "sam", name: "Sam" },
            online: true,
            canStart: true,
          });
        }
        await delay(100);
        return Response.json(null);
      },
    });
    const runner = makeDeviceRunner(
      server.url.href,
      jar,
      folders,
      async () => undefined
    );
    try {
      const report = await reported.promise;
      expect(report).toMatchObject({
        folders: folders
          .list("org:sam")
          .map(({ id, label }) => ({ id, label })),
      });
      expect(JSON.stringify(report)).not.toContain(root);
      expect(await runner.control({ _tag: "Add" })).toHaveLength(1);
      const folderId = folders.list("org:sam")[0]?.id;
      if (folderId === undefined) {
        throw new Error("Missing shared folder");
      }
      expect(await runner.control({ _tag: "Remove", id: folderId })).toEqual(
        []
      );
    } finally {
      runner.stop();
      await server.stop(true);
    }
  }));

test("sign-out prevents an in-flight session check from starting a runner", () =>
  withRepo(async (root) => {
    const folders = await openFolders(join(root, "settings.bin"), cipher);
    let devices = 0;
    const checked = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Response>();
    const server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () => {
        checked.resolve();
        return response.promise;
      },
    });
    const runner = makeDeviceRunner(
      server.url.href,
      jar,
      {
        ...folders,
        device: (scope) => {
          devices += 1;
          return folders.device(scope);
        },
      },
      async () => undefined
    );
    try {
      await checked.promise;
      runner.signedOut();
      response.resolve(Response.json(session));
      await delay(50);
      expect(devices).toBe(0);
    } finally {
      runner.stop();
      response.resolve(Response.json(null));
      await server.stop(true);
    }
  }));
