import { describe, expect, test } from "bun:test";
import { slackConversationUrl } from "@avazal/search/text/slack";
import { type ObjectRef, refKey } from "./object-ref";
import { parseRef } from "./parse-ref";
import { objectUrl, runUrl } from "./parsers/avazal";
import { gmailMessageUrl } from "./parsers/gmail";
import { googleEventUrl } from "./parsers/google-calendar";
import { linearIssueUrl } from "./parsers/linear";
import { slackFileUrl, slackListUrl, slackMemberUrl } from "./parsers/slack";

describe("Gmail", () => {
  test("reads the Message-ID from an rfc822 search link and restores its brackets", () => {
    expect(
      parseRef(
        "https://mail.google.com/mail/u/0/#search/rfc822msgid%3ACAB123%40mail.gmail.com"
      )
    ).toEqual({ _tag: "MailMessage", rfc822Id: "<CAB123@mail.gmail.com>" });
    expect(
      parseRef(
        "https://mail.google.com/mail/u/1/#search/rfc822msgid:<CAB123@mail.gmail.com>"
      )
    ).toEqual({ _tag: "MailMessage", rfc822Id: "<CAB123@mail.gmail.com>" });
  });
  test("round-trips the link it builds", () => {
    expect(parseRef(gmailMessageUrl("<a.b+c@x.io>"))).toEqual({
      _tag: "MailMessage",
      rfc822Id: "<a.b+c@x.io>",
    });
  });
  test("reads legacy and new thread tokens from any folder", () => {
    expect(
      parseRef("https://mail.google.com/mail/u/0/#inbox/18f2a3b4c5d6e7f8")
    ).toEqual({ _tag: "MailThread", threadId: "18f2a3b4c5d6e7f8" });
    expect(
      parseRef(
        "https://mail.google.com/mail/u/0/#label/Clients/FMfcgzQXJWDsKmFqlVbBXdHvPwrTkLzm"
      )
    ).toEqual({
      _tag: "MailThread",
      threadId: "FMfcgzQXJWDsKmFqlVbBXdHvPwrTkLzm",
    });
    expect(parseRef("https://mail.google.com/mail/u/0/#inbox")).toBeNull();
  });
});

describe("Google Calendar", () => {
  test("decodes the event and calendar from an eid", () => {
    expect(parseRef(googleEventUrl("abc123", "charlie@avazal.com"))).toEqual({
      _tag: "CalendarEvent",
      eventId: "abc123",
      calendarId: "charlie@avazal.com",
    });
  });
  test("keeps recurring instance ids and reads edit links", () => {
    const eid = btoa("abc123_20261101T150000Z team@group.calendar.google.com");
    expect(
      parseRef(`https://calendar.google.com/calendar/u/0/r/eventedit/${eid}`)
    ).toEqual({
      _tag: "CalendarEvent",
      eventId: "abc123_20261101T150000Z",
      calendarId: "team@group.calendar.google.com",
    });
  });
  test("ignores other Google pages and broken eids", () => {
    expect(parseRef("https://www.google.com/search?q=eid")).toBeNull();
    expect(
      parseRef("https://calendar.google.com/calendar/event?eid=%%%")
    ).toBeNull();
  });
});

describe("Slack", () => {
  test("reads channels and messages from permalinks, client and redirect links", () => {
    expect(parseRef(slackConversationUrl("acme", "C456", null))).toEqual({
      _tag: "ChatRef",
      conversation: "C456",
      message: null,
      thread: null,
    });
    expect(
      parseRef(
        "https://acme.enterprise.slack.com/archives/C456/p1720000000123456?thread_ts=1710000000.000001"
      )
    ).toEqual({
      _tag: "ChatRef",
      conversation: "C456",
      message: "1720000000.123456",
      thread: "1710000000.000001",
    });
    expect(parseRef("https://app.slack.com/client/T1/D789")).toMatchObject({
      conversation: "D789",
    });
    expect(
      parseRef("https://slack.com/app_redirect?team=T1&channel=C456")
    ).toMatchObject({ conversation: "C456" });
  });
  test("reads files and canvases", () => {
    expect(parseRef(slackFileUrl("T1", "F0AB12"))).toEqual({
      _tag: "RemoteFile",
      provider: "slack",
      fileId: "F0AB12",
    });
    expect(
      parseRef("https://acme.slack.com/files/U1/F0CD34/notes.pdf")
    ).toMatchObject({ fileId: "F0CD34" });
  });
  test("reads lists and list items from app and workspace hosts", () => {
    expect(
      parseRef(
        "https://autumnpricing.slack.com/lists/T07NPTDCQ/F09ABCDEF12?view=V1"
      )
    ).toEqual({ _tag: "ChatList", fileId: "F09ABCDEF12", item: null });
    expect(parseRef(slackListUrl("T1", "F0LIST", "Rec0ITEM"))).toEqual({
      _tag: "ChatList",
      fileId: "F0LIST",
      item: "Rec0ITEM",
    });
    expect(
      parseRef(
        "https://acme.enterprise.slack.com/lists/T1/F0LIST?record_id=Rec1"
      )
    ).toMatchObject({ item: "Rec1" });
    expect(
      parseRef("https://app.slack.com/lists/T1/F0LIST?record_id=bogus")
    ).toMatchObject({ item: null });
  });
  test("reads profiles, huddles, client threads and app deep links", () => {
    expect(parseRef("https://acme.slack.com/team/U0ALICE")).toEqual({
      _tag: "ChatMember",
      member: "U0ALICE",
    });
    expect(parseRef("https://app.slack.com/team/T1/W0BOB/")).toEqual({
      _tag: "ChatMember",
      member: "W0BOB",
    });
    expect(parseRef(slackMemberUrl("T1", "U0ALICE"))).toEqual({
      _tag: "ChatMember",
      member: "U0ALICE",
    });
    expect(parseRef("https://app.slack.com/huddle/T1/C0ROOM")).toMatchObject({
      _tag: "ChatRef",
      conversation: "C0ROOM",
      message: null,
    });
    expect(
      parseRef(
        "https://app.slack.com/client/T1/C0ROOM/thread/C0ROOM-1720000000.123456"
      )
    ).toEqual({
      _tag: "ChatRef",
      conversation: "C0ROOM",
      message: "1720000000.123456",
      thread: "1720000000.123456",
    });
    expect(
      parseRef("slack://channel?team=T1&id=C0ROOM&message=1720000000.123456")
    ).toMatchObject({ conversation: "C0ROOM", message: "1720000000.123456" });
    expect(parseRef("slack://file?team=T1&id=F0DOC")).toEqual({
      _tag: "RemoteFile",
      provider: "slack",
      fileId: "F0DOC",
    });
    expect(parseRef("slack://list?team=T1&id=F0LIST")).toEqual({
      _tag: "ChatList",
      fileId: "F0LIST",
      item: null,
    });
  });
  test("ignores unsupported Slack pages and lookalikes", () => {
    for (const url of [
      "https://app.slack.com/lists/T1/notafile",
      "https://acme.slack.com/team/T1",
      "https://slack.com.evil.test/lists/T1/F0LIST",
      "http://acme.slack.com/lists/T1/F0LIST",
      "https://user@acme.slack.com/lists/T1/F0LIST",
      "https://api.slack.com/methods",
      "slack://open?team=T1",
      "slack://user?team=T1",
    ]) {
      expect(parseRef(url)).toBeNull();
    }
  });
});

describe("Google Drive", () => {
  test("reads docs, sheets, slides and drive files", () => {
    for (const url of [
      "https://docs.google.com/document/d/1AbC-d_E/edit",
      "https://docs.google.com/spreadsheets/d/1AbC-d_E/edit#gid=0",
      "https://docs.google.com/presentation/d/1AbC-d_E/view",
      "https://drive.google.com/file/d/1AbC-d_E/view",
      "https://drive.google.com/open?id=1AbC-d_E",
    ]) {
      expect(parseRef(url)).toEqual({
        _tag: "RemoteFile",
        provider: "google-drive",
        fileId: "1AbC-d_E",
      });
    }
  });
});

describe("Linear", () => {
  test("reads issue links with or without a slug and keys by workspace", () => {
    const issue: ObjectRef = {
      _tag: "LinearIssue",
      workspace: "acme",
      identifier: "ENG-123",
    };
    for (const url of [
      "https://linear.app/acme/issue/ENG-123/export-hangs-on-large-csvs",
      "https://linear.app/acme/issue/eng-123",
      linearIssueUrl("acme", "ENG-123"),
    ]) {
      expect(parseRef(url)).toEqual(issue);
    }
    expect(String(refKey(issue))).toBe("LinearIssue:acme:ENG-123");
  });
  test("ignores other Linear pages and lookalike hosts", () => {
    for (const url of [
      "https://linear.app/acme/project/roadmap-1a2b",
      "https://linear.app/acme/team/ENG/active",
      "https://linear.app.evil.com/acme/issue/ENG-1",
      "http://linear.app/acme/issue/ENG-1",
      "https://linear.app/acme/issue/ENG-0",
    ]) {
      expect(parseRef(url)).toBeNull();
    }
  });
});

describe("Avazal", () => {
  test("reads object links and the old query routes", () => {
    expect(parseRef(objectUrl("cevt_1"))).toEqual({
      _tag: "Avazal",
      id: "cevt_1",
      message: null,
      thread: null,
    });
    expect(parseRef("https://www.avazal.com/?thread=mthr_1")).toMatchObject({
      id: "mthr_1",
      thread: null,
    });
    expect(
      parseRef("https://avazal.com/calendar?date=2026-11-01&event=cevt_1")
    ).toMatchObject({ id: "cevt_1" });
    expect(
      parseRef("https://app.avazal.com/files?document=doc_1")
    ).toMatchObject({ id: "doc_1" });
    expect(
      parseRef(
        "https://www.avazal.com/chat?conversation=chcv_1&message=1720000000.123456&thread=1710000000.000001"
      )
    ).toEqual({
      _tag: "Avazal",
      id: "chcv_1",
      message: "1720000000.123456",
      thread: "1710000000.000001",
    });
  });
  test("reads agent run links and run ids", () => {
    const run = {
      _tag: "Avazal",
      id: "arun_1",
      message: null,
      thread: null,
    } as const;
    expect(parseRef(runUrl("arun_1"))).toEqual(run);
    expect(parseRef("https://app.avazal.com/agents?run=arun_1")).toEqual(run);
    expect(parseRef("/agents?run=arun_1", "localhost:3015")).toEqual(run);
    expect(parseRef("/w/agents?run=arun_1", "localhost:3015")).toEqual(run);
    expect(parseRef(objectUrl("arun_1"))).toEqual(run);
    expect(parseRef("https://www.avazal.com/agents")).toBeNull();
    expect(parseRef("https://www.avazal.com/agents?run=acred_1")).toBeNull();
  });
  test("accepts the current host and app-relative paths, rejects others", () => {
    expect(
      parseRef("http://localhost:3015/o/doc_1", "localhost:3015")
    ).toMatchObject({ id: "doc_1" });
    expect(parseRef("/o/mthr_1")).toMatchObject({ id: "mthr_1" });
    expect(parseRef("https://evil.example/o/mthr_1")).toBeNull();
    expect(parseRef("https://www.avazal.com/o/usr_1")).toBeNull();
    expect(
      parseRef("https://www.avazal.com/?compose=new&thread=mthr_1")
    ).toBeNull();
  });
});

test("unrelated links parse to nothing", () => {
  expect(parseRef("https://example.com/a")).toBeNull();
  expect(parseRef("not a url")).toBeNull();
});

test("refKey is stable per object and focus", () => {
  const a = parseRef(slackConversationUrl("acme", "C456", "1720000000.123456"));
  const b = parseRef(
    "https://other.slack.com/archives/C456/p1720000000123456?thread_ts=1"
  );
  expect(a && refKey(a)).toBe(b && refKey(b));
  expect(a && refKey(a)).not.toBe(
    refKey({
      _tag: "ChatRef",
      conversation: "C456",
      message: null,
      thread: null,
    })
  );
});
