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
        const { call, channel, conversationId, workspaceId } =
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
          "email:Contact",
          "phone:Contact",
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
        expect(
          Object.fromEntries(
            (yield* fake.surfaces.listAccess(list.body.fileId)) ?? []
          )
        ).toEqual({ [channel]: "write" });

        const fieldId = (name: string) =>
          read.body.fields.find(
            (field: { name: string }) => field.name === name
          ).id;
        const ref = (kind: string, url: string) => ({
          _tag: "Refs",
          refs: [{ kind, url, label: null }],
        });
        const values = {
          email: { _tag: "Contact", value: "ana@example.com" },
          phone: { _tag: "Contact", value: "+1 555 0100" },
          rating: { _tag: "Number", value: 4 },
          link: { _tag: "Link", url: "https://example.com/brief" },
          channel: ref("channel", `https://app.slack.com/archives/${channel}`),
          attachment: ref("file", "https://app.slack.com/files/_/F0BRIEF"),
          reference: ref("file", "https://app.slack.com/files/_/F0SPEC"),
        };
        const created = yield* call(
          `/v1/chat/conversations/${conversationId}/lists/${list.body.fileId}/items`,
          json("POST", {
            values: Object.fromEntries(
              Object.entries(values).map(([name, value]) => [
                fieldId(name),
                value,
              ])
            ),
          })
        );
        expect(created.status).toBe(200);
        expect(
          Object.fromEntries(
            Object.keys(values).map((name) => [
              name,
              created.body.values[fieldId(name)],
            ])
          )
        ).toEqual(values);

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
            code: "not_allowed",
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
