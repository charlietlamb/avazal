import { expect } from "bun:test";
import { uriOf } from "@avazal/agent-api/mcp-resources";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { FileNode } from "@avazal/schema/documents/documents";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { slackFilePageUrl } from "@avazal/schema/refs/parsers/slack";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { ChatApiHarness, signedIn } from "../chat/chat-read-harness";
import { connectWithChannel, json, SLACK } from "../chat/chat-write-harness";
import {
  connectMcp,
  listToolNames,
  mintKey,
  readTool,
  toolText,
  workspaceMcpWithSite,
} from "./workspace-mcp-client";

const SCOPES = ["messages:read", "tasks:read", "documents:read"] as const;
const DOC_MARKDOWN = "# MCP fixture\n";
const DOC_TITLE = "MCP fixture.md";
const CHAT_TEXT = "MCP message in a private channel";
const TASK_TITLE = "Verify the workspace fixture";
const FILE_NAME = "mcp-fixture.txt";

const SELF_HOSTED_SITE = "https://workspace.example.test";
const FORWARDED_HOST = "proxy.example.test";
const FORWARDED = {
  "x-forwarded-host": FORWARDED_HOST,
  "x-forwarded-proto": "https",
};

const seedSlack = Effect.gen(function* () {
  const slack = yield* SlackFake;
  const { call, channel, conversationId, refresh } = yield* connectWithChannel(
    "mcp-fixture",
    "private_channel"
  );
  const message = yield* slack.post({
    channel,
    user: SLACK.bob,
    text: CHAT_TEXT,
  });
  const file = yield* slack.shareMedia(slack.baseUrl, {
    channel,
    user: SLACK.bob,
    name: FILE_NAME,
    mimeType: "text/plain",
    bytes: new TextEncoder().encode("fixture file").buffer,
  });
  const list = yield* slack.surfaces.addList({
    title: "MCP checklist",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
    ],
    items: [{ fields: { Col0: { text: TASK_TITLE } } }],
  });
  yield* refresh(channel);
  return {
    call,
    message: `${conversationId}@${message.ts}`,
    messagePath: objectUrl(conversationId, message.ts, ""),
    taskPath: objectUrl(`tsk_${list.id}.${list.itemIds[0]}`, null, ""),
    file: `${conversationId}/${file.fileId}`,
    fileUrl: slackFilePageUrl(file.fileId),
    task: `${conversationId}/${list.id}/${list.itemIds[0]}`,
  };
});

it.live(ChatApiHarness, 60_000)("workspace MCP API keys over HTTP", (it) => {
  it.effect(
    "reads private Slack data and documents in both toolsets, without leaking across tenants",
    () =>
      Effect.gen(function* () {
        const { call, message, messagePath, file, fileUrl, task, taskPath } =
          yield* seedSlack;
        const created = yield* call(
          "/v1/documents",
          json("POST", {
            parentId: null,
            kind: "file",
            name: DOC_TITLE,
            markdown: DOC_MARKDOWN,
          })
        );
        expect(created.status).toBe(201);
        const { id: doc } = yield* Schema.decodeUnknown(FileNode)(created.body);
        const uri = uriOf("documents", doc);
        const origin = yield* workspaceMcpWithSite(SELF_HOSTED_SITE);
        const hostedOrigin = yield* workspaceMcpWithSite(undefined);
        const secret = yield* mintKey(call, ...SCOPES);
        const workflow = yield* connectMcp(
          origin,
          secret,
          "workflow",
          "authorization",
          FORWARDED
        );
        const hosted = yield* connectMcp(hostedOrigin, secret);
        const operations = yield* connectMcp(
          origin,
          secret,
          "operations",
          "x-api-key",
          FORWARDED
        );
        const other = yield* signedIn("mcp-unrelated-tenant");
        const outsider = yield* connectMcp(
          origin,
          yield* mintKey(other.call, ...SCOPES)
        );

        const workflowTools = yield* listToolNames(workflow);
        const operationTools = yield* listToolNames(operations);
        expect(workflowTools).toContain("read");
        expect(workflowTools).not.toContain("messages_get");
        expect(workflowTools).not.toContain("send");
        expect(operationTools).not.toContain("read");
        expect(operationTools).not.toContain("messages_create");

        const reads = [
          [
            "message",
            "messages_get",
            message,
            (site: string) => ({
              message: {
                markdown: CHAT_TEXT,
                source: "slack",
                url: site + messagePath,
              },
            }),
          ],
          [
            "task",
            "tasks_get",
            task,
            (site: string) => ({
              id: task,
              title: TASK_TITLE,
              source: "slack",
              url: site + taskPath,
            }),
          ],
          [
            "file",
            "files_get",
            file,
            () => ({
              id: file,
              name: FILE_NAME,
              source: "slack",
              url: fileUrl,
            }),
          ],
          [
            "document",
            "documents_get",
            doc,
            (site: string) => ({
              id: doc,
              markdown: DOC_MARKDOWN,
              url: objectUrl(doc, null, site),
            }),
          ],
        ] as const;
        for (const [type, name, id, expected] of reads) {
          expect(operationTools).toContain(name);
          for (const [client, tool, args, site] of [
            [workflow, "read", { type, id }, SELF_HOSTED_SITE],
            [operations, name, { id }, SELF_HOSTED_SITE],
            [hosted, "read", { type, id }, SITE_ORIGIN],
          ] as const) {
            const result = yield* toolText(client, tool, args);
            const wire = JSON.stringify(result);
            expect(wire.includes(secret)).toBe(false);
            expect(wire).not.toContain(FORWARDED_HOST);
            expect(result.isError).toBe(false);
            expect(
              Schema.decodeUnknownSync(Schema.parseJson())(result.text)
            ).toMatchObject(expected(site));
            if (result.structuredContent !== undefined) {
              expect(result.structuredContent).toMatchObject(expected(site));
            }
          }
          const denied = yield* toolText(outsider, "read", { type, id });
          expect(denied.isError, type).toBe(true);
          expect(denied.text, type).toContain(
            type === "document" ? "DocumentNotFound" : "404"
          );
        }

        const resources = yield* Effect.promise(() => workflow.listResources());
        expect(resources.resources).toContainEqual(
          expect.objectContaining({ uri, name: DOC_TITLE })
        );
        const resource = yield* Effect.promise(() =>
          workflow.readResource({ uri })
        );
        expect(resource.contents).toContainEqual(
          expect.objectContaining({
            uri,
            text: expect.stringContaining(
              objectUrl(doc, null, SELF_HOSTED_SITE)
            ),
          })
        );
        expect(JSON.stringify(resource).includes(secret)).toBe(false);
        const outsiderResources = yield* Effect.promise(() =>
          outsider.listResources()
        );
        expect(outsiderResources.resources).not.toContainEqual(
          expect.objectContaining({ uri })
        );
        yield* Effect.promise(
          async () =>
            await expect(outsider.readResource({ uri })).rejects.toThrow(
              "Avazal returned 404"
            )
        );

        const docsOnly = yield* connectMcp(
          origin,
          yield* mintKey(call, "documents:read")
        );
        expect(
          yield* readTool(docsOnly, "read", { type: "document", id: doc })
        ).toMatchObject({ id: doc });
        expect(
          yield* toolText(docsOnly, "read", { type: "message", id: message })
        ).toMatchObject({
          isError: true,
          text: expect.stringContaining("read needs type"),
        });
        yield* Effect.promise(
          async () =>
            await expect(
              operations.callTool({
                name: "documents_update",
                arguments: { id: doc, title: "Not permitted" },
              })
            ).rejects.toThrow("Unknown tool documents_update")
        );
      }).pipe(Effect.scoped)
  );
});
