import { expect } from "bun:test";
import { DocumentSync } from "@avazal/documents/sync/document-sync";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { Document } from "@avazal/schema/documents/documents";
import { DocumentOperation } from "@avazal/schema/documents/sync";
import { Effect, Schema } from "effect";
import { connectSlack, SLACK } from "../chat/chat-write-harness";

export const documentFixture = (
  slug: string,
  loseNextResponse = false,
  readOnly = false
) =>
  Effect.gen(function* () {
    const linked = yield* connectSlack(slug);
    const fake = yield* SlackFake;
    const fileId = yield* fake.surfaces.addCanvas({
      title: `Canvas ${slug}`,
      html: "<p>Initial</p>",
      markdown: "Initial",
      user: linked.memberId,
      loseNextResponse,
      readOnly,
    });
    const token = yield* fake.grantToken(linked.memberId, [
      "canvases:read",
      "canvases:write",
    ]);
    const remoteCall = (method: string, body: object) =>
      Effect.promise(async () => {
        const response = await fetch(`${fake.apiUrl}/${method}`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ canvas_id: fileId, ...body }),
        });
        return response.json();
      });
    const editRemote = (markdown: string) =>
      remoteCall("canvases.edit", {
        changes: [
          {
            operation: "replace",
            document_content: { type: "markdown", markdown },
          },
        ],
      }).pipe(
        Effect.flatMap(
          Schema.decodeUnknown(Schema.Struct({ ok: Schema.Literal(true) }))
        )
      );
    const readRemote = remoteCall("canvases.getContent", {
      content_type: "markdown",
    }).pipe(
      Effect.flatMap(
        Schema.decodeUnknown(
          Schema.Struct({ ok: Schema.Literal(true), content: Schema.String })
        )
      ),
      Effect.map((result) => {
        const heading = `# Canvas ${slug}\n\n`;
        expect(result.content.startsWith(heading)).toBe(true);
        return result.content.slice(heading.length);
      })
    );
    const connected = yield* linked.call("/v1/documents/slack/connect", {
      method: "POST",
      body: JSON.stringify({
        conversationId: linked.conversationOf(SLACK.general),
        fileId,
      }),
    });
    expect(connected.status).toBe(200);
    const document = yield* Schema.decodeUnknown(Document)(connected.body);
    const path = `/v1/documents/${document.node.id}`;
    const read = () =>
      linked
        .call(path)
        .pipe(
          Effect.flatMap((response) =>
            Schema.decodeUnknown(Document)(response.body)
          )
        );
    const draft = (current: Document, markdown: string) =>
      linked
        .call(`${path}/draft`, {
          method: "PUT",
          body: JSON.stringify({
            baseRevisionId:
              current.draft?.baseRevisionId ?? current.node.revisionId,
            expectedGeneration: current.draft?.generation ?? 0,
            markdown,
          }),
        })
        .pipe(
          Effect.tap((response) =>
            Effect.sync(() => expect(response.status).toBe(200))
          ),
          Effect.flatMap((response) =>
            Schema.decodeUnknown(Document)(response.body)
          )
        );
    const publish = (
      generation: number,
      key: string,
      bodyWrite = "replace-document"
    ) =>
      linked.call(`${path}/publish`, {
        method: "POST",
        body: JSON.stringify({
          expectedGeneration: generation,
          idempotencyKey: key,
          bodyWrite,
        }),
      });
    const process = (operation: DocumentOperation) =>
      Effect.flatMap(DocumentSync, (sync) => sync.process(operation.id));
    const operation = (id: string) =>
      linked
        .call(`${path}/operations/${id}`)
        .pipe(
          Effect.flatMap((response) =>
            Schema.decodeUnknown(DocumentOperation)(response.body)
          )
        );
    return {
      ...linked,
      fake,
      fileId,
      document,
      path,
      read,
      draft,
      publish,
      process,
      operation,
      readRemote,
      editRemote,
    };
  });
