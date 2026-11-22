import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectWithChannel, json } from "./chat-write-harness";

it.live(ChatApiHarness, 120_000)("chat surface create api", (it) => {
  it.effect(
    "create surface makes a tabbed canvas and a list with every field type",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, conversationId, workspaceId } =
          yield* connectWithChannel("surf-create");
        const path = `/v1/chat/conversations/${conversationId}/surfaces`;
        const canvas = yield* call(
          path,
          json("POST", { _tag: "Canvas", title: "  Launch notes " })
        );
        const { link, ...entry } = canvas.body;
        expect([canvas.status, { ...entry, fileId: "F" }, link]).toEqual([
          201,
          {
            kind: "canvas",
            fileId: "F",
            title: "Launch notes",
            conversationId,
            documentId: null,
          },
          {
            appUrl: `slack://file?team=T0FAKE&id=${entry.fileId}`,
            webUrl: `https://app.slack.com/docs/T0FAKE/${entry.fileId}`,
          },
        ]);
        const directory = yield* call(
          `/v1/chat/workspaces/${workspaceId}/canvases`,
          json("GET")
        );
        expect(directory.body.canvases).toContainEqual(entry);

        const kinds = [
          "text",
          "number",
          "select",
          "person",
          "date",
          "checkbox",
          "rating",
          "vote",
          "link",
          "email",
          "phone",
          "message",
          "channel",
          "canvas",
          "attachment",
          "reference",
          "created_by",
          "last_edited_by",
          "created_time",
          "last_edited_time",
        ];
        const list = yield* call(
          path,
          json("POST", {
            _tag: "List",
            title: "Launch tracker",
            fields: kinds.map((kind) => ({
              name: kind,
              kind,
              ...(kind === "select"
                ? { multi: true, options: ["Todo", "Done"] }
                : {}),
            })),
          })
        );
        expect([list.status, list.body.kind]).toEqual([201, "list"]);
        const read = yield* call(
          `/v1/chat/conversations/${conversationId}/lists/${list.body.fileId}`,
          json("GET")
        );
        expect(
          read.body.fields.map(
            (field: { name: string; type: { _tag: string } }) =>
              `${field.name}:${field.type._tag}`
          )
        ).toEqual([
          "Name:Text",
          "text:Text",
          "number:Number",
          "select:Choice",
          "person:Person",
          "date:Date",
          "checkbox:Checkbox",
          "rating:Rating",
          "vote:Vote",
          "link:Link",
          "email:Text",
          "phone:Text",
          "message:Ref",
          "channel:Ref",
          "canvas:Ref",
          "attachment:Ref",
          "reference:Ref",
          "created_by:Person",
          "last_edited_by:Person",
          "created_time:Date",
          "last_edited_time:Date",
        ]);
        expect(read.body.fields[3].type.options).toEqual([
          { id: "opt1", label: "Todo", color: "blue", group: null },
          { id: "opt2", label: "Done", color: "green", group: null },
        ]);

        yield* fake.surfaces.setListsAllowed(false);
        const refused = yield* call(
          path,
          json("POST", { _tag: "List", title: "Nope", fields: [] })
        );
        yield* fake.surfaces.setListsAllowed(true);
        expect(refused).toEqual({
          status: 422,
          body: {
            _tag: "ChatRejected",
            reason: "Your Slack plan doesn't include this",
          },
        });
        const blank = yield* call(
          path,
          json("POST", { _tag: "Canvas", title: "   " })
        );
        expect(blank.status).toBe(400);
      }).pipe(Effect.scoped)
  );
});
