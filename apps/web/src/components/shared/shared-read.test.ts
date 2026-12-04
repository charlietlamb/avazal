import { describe, expect, it } from "bun:test";
import { linkAction, opensInPlace } from "@/components/shared/shared-access";
import type {
  SharedDocObject,
  SharedRunObject,
} from "@/components/shared/shared-api";
import { groupBlocks } from "@/components/shared/shared-doc-groups";
import { docMeta } from "@/components/shared/shared-doc-meta";
import { appLinkOf } from "@/components/shared/shared-links";
import { isSettled, runMeta } from "@/components/shared/shared-run-meta";

const place = {
  conversationId: "chcv_a",
  conversationName: "launch",
  conversationKind: "channel",
  workspaceId: "w",
  workspaceName: "Autumn",
  viewer: { _tag: "Link" },
} as const;

const run = {
  ...place,
  _tag: "Run",
  title: "Why CSV exports stop at 9,998 rows",
  agentName: "Avazal",
  runBy: "Priya Raman",
  state: "done",
  startedAt: new Date("2026-11-29T10:21:00Z"),
  endedAt: new Date("2026-11-29T10:23:14Z"),
  prompt: "Find out why.",
  steps: [],
  answer: [],
} as unknown as SharedRunObject;

const doc = {
  ...place,
  _tag: "Doc",
  title: "Mintlify rollout plan",
  authorName: "Charlie Lamb",
  editedAt: new Date("2026-11-29T10:00:00Z"),
  snapshotAt: new Date("2026-11-29T11:00:00Z"),
  blocks: [],
} as unknown as SharedDocObject;

describe("docMeta", () => {
  const now = new Date("2026-11-29T12:00:00Z");

  it("names the author, the last edit and the snapshot a link visitor reads", () => {
    const meta = docMeta(doc, now);
    expect(meta.slice(0, 2)).toEqual(["Charlie Lamb", "Edited 2 hours ago"]);
    expect(meta[2]).toStartWith("Snapshot from ");
  });

  it("drops the edit when Slack never stamped one", () => {
    expect(docMeta({ ...doc, editedAt: null }, now)).toHaveLength(2);
  });

  it("shows members no snapshot label, since they read the live canvas", () => {
    expect(docMeta({ ...doc, viewer: { _tag: "Member" } }, now)).toEqual([
      "Charlie Lamb",
      "Edited 2 hours ago",
    ]);
  });
});

describe("groupBlocks", () => {
  it("keeps prose together and gathers consecutive checks into one list", () => {
    const groups = groupBlocks([
      { _tag: "Paragraph", text: "a" },
      { _tag: "Heading", text: "b" },
      { _tag: "Check", text: "c", checked: true },
      { _tag: "Check", text: "d", checked: false },
      { _tag: "Paragraph", text: "e" },
    ]);
    expect(groups.map((group) => group._tag)).toEqual([
      "Prose",
      "Checks",
      "Prose",
    ]);
    expect(groups[1]).toEqual({
      _tag: "Checks",
      checks: [
        { _tag: "Check", text: "c", checked: true },
        { _tag: "Check", text: "d", checked: false },
      ],
    });
  });

  it("returns nothing for an empty doc", () => {
    expect(groupBlocks([])).toEqual([]);
  });
});

describe("opensInPlace", () => {
  it("opens link and guest views and every card but a dead link", () => {
    expect(opensInPlace(run)).toBe(true);
    expect(opensInPlace({ state: "sign_in" })).toBe(true);
    expect(opensInPlace({ state: "request" })).toBe(true);
    expect(opensInPlace({ state: "gone" })).toBe(false);
  });

  it("sends members to the full view", () => {
    expect(opensInPlace({ ...run, viewer: { _tag: "Member" } })).toBe(false);
  });
});

describe("shared read pages", () => {
  it("asks link visitors to sign in to follow up on a run and to edit anything else", () => {
    expect(linkAction(run)).toBe("follow up");
    expect(linkAction(doc)).toBe("edit");
  });

  it("opens docs in files and runs in agents", () => {
    expect(appLinkOf("arun_1", run)).toEqual({
      to: "/w/agents",
      search: expect.objectContaining({ run: "arun_1" }),
    });
    expect(appLinkOf("doc_1", doc)).toEqual({
      to: "/w/files",
      search: expect.objectContaining({ document: "doc_1" }),
    });
  });

  it("describes who ran it, when and for how long", () => {
    expect(runMeta(run, new Date("2026-11-29T12:00:00Z"), "UTC")).toBe(
      "Run by Priya Raman · Today 10:21 AM · 2m"
    );
    expect(isSettled("done")).toBe(true);
    expect(isSettled("review")).toBe(true);
    expect(isSettled("working")).toBe(false);
  });
});
