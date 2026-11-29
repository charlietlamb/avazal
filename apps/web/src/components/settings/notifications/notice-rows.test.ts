import { describe, expect, test } from "bun:test";
import {
  DEFAULT_NOTICE_SETTINGS,
  hasNoticeChannel,
  NoticeKind,
  NoticeSettings,
} from "@avazal/schema/chat/notices/notice-settings";
import { Schema } from "effect";
import { NOTICE_GROUPS } from "@/components/settings/notifications/notice-rows";

const rowKinds = NOTICE_GROUPS.flatMap(({ rows }) =>
  rows.map(({ kind }) => kind)
);

describe("notice rows", () => {
  test("every notice kind has exactly one row", () => {
    expect([...rowKinds].sort()).toEqual([...NoticeKind.literals].sort());
  });

  test("urgent sits first in the Avazal group", () => {
    const avazal = NOTICE_GROUPS.find(({ title }) => title === "Avazal");
    expect(avazal?.rows[0]).toEqual({
      kind: "urgent",
      label: "Urgent asks for me",
    });
  });

  test("UR-10: Slack DM is a checkbox only on urgent and agent rows", () => {
    expect(
      rowKinds.filter((kind) => hasNoticeChannel(kind, "slackDm"))
    ).toEqual(["urgent", "agent"]);
  });

  test("With Slack open applies only to Slack rows; Desktop and In app to every row", () => {
    expect(
      rowKinds.filter((kind) => hasNoticeChannel(kind, "slackOpen"))
    ).toEqual(["dm", "mention", "reply", "keyword"]);
    expect(rowKinds.every((kind) => hasNoticeChannel(kind, "desktop"))).toBe(
      true
    );
    expect(rowKinds.every((kind) => hasNoticeChannel(kind, "inApp"))).toBe(
      true
    );
  });

  test("UR-09: stored settings with no urgent key decode to Desktop on, In app on, Slack DM off; agent DM defaults on", () => {
    const decoded = Schema.decodeUnknownSync(NoticeSettings)({
      dm: { desktop: false, inApp: true, slackOpen: true },
    });
    expect(decoded.urgent).toEqual(DEFAULT_NOTICE_SETTINGS.urgent);
    expect(decoded.urgent).toMatchObject({
      desktop: true,
      inApp: true,
      slackDm: false,
    });
    expect(decoded.agent.slackDm).toBe(true);
    expect(decoded.dm.slackDm).toBe(false);
  });

  test("a stored agent setting saved before Slack DM existed takes the agent default, on", () => {
    const decoded = Schema.decodeUnknownSync(NoticeSettings)({
      agent: { desktop: true, inApp: false, slackOpen: false },
      urgent: { desktop: false, inApp: true, slackOpen: false },
    });
    expect(decoded.agent).toEqual({
      desktop: true,
      inApp: false,
      slackOpen: false,
      slackDm: true,
    });
    expect(decoded.urgent.slackDm).toBe(false);
  });
});
