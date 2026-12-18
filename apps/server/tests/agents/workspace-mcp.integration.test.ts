import { expect } from "bun:test";
import { uriOf } from "@avazal/agent-api/mcp-resources";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { FileNode } from "@avazal/schema/documents/documents";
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
  workspaceMcpOrigin,
} from "./workspace-mcp-client";

const SCOPES = ["messages:read", "tasks:read", "documents:read"] as const;
const DOC_MARKDOWN = "# MCP fixture\n";
const DOC_TITLE = "MCP fixture.md";
const CHAT_TEXT = "MCP message in a private channel";
const TASK_TITLE = "Verify the workspace fixture";
const FILE_NAME = "mcp-fixture.txt";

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
    file: `${conversationId}/${file.fileId}`,
    task: `${conversationId}/${list.id}/${list.itemIds[0]}`,
  };
});

it.live(ChatApiHarness, 60_000)("workspace MCP API keys over HTTP", (it) => {
  it.effect(
    "reads private Slack data and documents in both toolsets, without leaking across tenants",
    () =>
      Effect.gen(function* () {
        const { call, message, file, task } = yield* seedSlack;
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
        const origin = yield* workspaceMcpOrigin;
        const secret = yield* mintKey(call, ...SCOPES);
        const workflow = yield* connectMcp(origin, secret);
        const operations = yield* connectMcp(
          origin,
          secret,
          "operations",
          "x-api-key"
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
            { message: { markdown: CHAT_TEXT, source: "slack" } },
          ],
          [
            "task",
            "tasks_get",
            task,
            { id: task, title: TASK_TITLE, source: "slack" },
          ],
          [
            "file",
            "files_get",
            file,
            { id: file, name: FILE_NAME, source: "slack" },
          ],
          [
            "document",
            "documents_get",
            doc,
            { id: doc, markdown: DOC_MARKDOWN },
          ],
        ] as const;
        for (const [type, name, id, expected] of reads) {
          expect(operationTools).toContain(name);
          const result = yield* readTool(workflow, "read", { type, id });
          expect(result).toMatchObject(expected);
          expect(yield* readTool(operations, name, { id })).toMatchObject(
            expected
          );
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
            text: expect.stringContaining("MCP fixture"),
          })
        );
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
