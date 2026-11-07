import { expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import { renderToStaticMarkup } from "react-dom/server";
import type { ChannelRow } from "@/settings/slack-import/slack-import-rows";
import { ChannelImportList } from "./channel-import-list";

const row = (name: string, enabled: boolean): ChannelRow => ({
  conversationId: ConversationId.make(`chcv_${name}`),
  enabled,
  joined: true,
  history: "waiting",
  messages: 0,
  external: false,
  title: `#${name}`,
});

const render = (loading: boolean, rows: readonly ChannelRow[]) =>
  renderToStaticMarkup(
    <ChannelImportList
      joining={null}
      loading={loading}
      mode="selected"
      onJoin={() => undefined}
      onToggle={() => undefined}
      rows={rows}
    />
  );

test("a workspace still syncing shows loading rows instead of an empty list", () => {
  const html = render(true, []);
  expect(html).toContain("Loading channels from Slack");
  expect(html).toContain("Loading from Slack…");
  expect(html).not.toContain("No channels match.");
  expect(html).not.toContain("No channels in this workspace yet.");
});

test("channels that arrive mid-sync are listed while the count says it is still loading", () => {
  const html = render(true, [row("general", true)]);
  expect(html).toContain("#general");
  expect(html).toContain("Loading from Slack…");
  expect(html).not.toContain("Loading channels from Slack");
});

test("a synced workspace counts the channels switched on", () => {
  const html = render(false, [row("general", true), row("random", false)]);
  expect(html).toContain("1 of 2 on");
  expect(html).not.toContain("Loading from Slack…");
});

test("a synced workspace without channels says so", () => {
  expect(render(false, [])).toContain("No channels in this workspace yet.");
});
