import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { ExternalId } from "@avazal/schema/chat/ids";
import { historyChanges } from "@avazal/slack/mapping/history/from-history";
import { MessagePage } from "@avazal/slack/schemas/responses";
import { Schema } from "effect";

const directory = new URL("../../../fakes/fixtures/slack/", import.meta.url);
const decodePage = Schema.decodeUnknownSync(MessagePage);

const captured = (await readdir(directory)).filter((name) =>
  name.endsWith(".history.json")
);

test("there is at least one captured history fixture", () => {
  expect(captured.length).toBeGreaterThan(0);
});

for (const name of captured) {
  test(`${name} decodes and every message maps`, async () => {
    const page = decodePage(await Bun.file(new URL(name, directory)).json());
    const channel = ExternalId.make(name.split(".")[0] ?? "C0UNKNOWN");
    const upserted = historyChanges(channel, page.messages).filter(
      (change) => change._tag === "MessageUpserted"
    );
    expect(upserted.length).toBe(page.messages.length);
  });
}
