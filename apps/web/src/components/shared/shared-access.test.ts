import { describe, expect, it } from "bun:test";
import { SharedRole } from "@avazal/schema/shared/api";
import { Schema } from "effect";
import {
  canEdit,
  isMember,
  partnerOf,
  readOnlySource,
} from "@/components/shared/shared-access";
import { parseStreamEvent } from "@/components/shared/shared-api";
import { placeholderSource } from "@/components/tasks/placeholder-source";

const decodeViewer = Schema.decodeUnknownSync(SharedRole);

describe("shared viewer", () => {
  it("decodes each viewer kind", () => {
    expect(decodeViewer({ _tag: "Guest", teamName: "Mintlify" })).toEqual({
      _tag: "Guest",
      teamName: "Mintlify",
    });
    expect(decodeViewer({ _tag: "Link" })).toEqual({ _tag: "Link" });
  });

  it("only link viewers are read-only and only members skip the footer", () => {
    expect(canEdit({ _tag: "Link" })).toBe(false);
    expect(canEdit({ _tag: "Guest", teamName: "Mintlify" })).toBe(true);
    expect(canEdit({ _tag: "Member" })).toBe(true);
    expect(isMember({ _tag: "Member" })).toBe(true);
    expect(isMember({ _tag: "Link" })).toBe(false);
  });
});

describe("partnerOf", () => {
  const base = {
    _tag: "List",
    conversationId: "chcv_a",
    conversationName: "launch",
    conversationKind: "channel",
    workspaceId: "w",
    workspaceName: "Avazal",
    fileId: "F1",
    title: "Todo",
  };

  it("names the guest's own team, else the Slack Connect partner", () => {
    const guest = { ...base, viewer: { _tag: "Guest", teamName: "Mintlify" } };
    const member = { ...base, viewer: { _tag: "Member" } };
    expect(partnerOf(guest as never)).toBe("Mintlify");
    expect(partnerOf({ ...member, partnerTeamName: "Acme" } as never)).toBe(
      "Acme"
    );
    expect(partnerOf(member as never)).toBeUndefined();
  });
});

describe("readOnlySource", () => {
  it("turns off creating and editing every field", () => {
    const source = placeholderSource({ tabs: [] } as never, "F1" as never);
    const locked = readOnlySource({
      ...source,
      capabilities: { create: true, comments: "native" },
      fields: [{ id: "a", editable: true } as never],
    });
    expect(locked.capabilities).toEqual({ create: false, comments: "native" });
    expect(locked.fields.every((field) => !field.editable)).toBe(true);
  });
});

describe("parseStreamEvent", () => {
  it("maps file.changed and presence, ignoring anything else", () => {
    expect(parseStreamEvent("file.changed", "{}")).toEqual({ _tag: "Changed" });
    expect(
      parseStreamEvent(
        "presence",
        JSON.stringify({ viewers: [{ name: "Lena", image: null }] })
      )
    ).toEqual({ _tag: "Presence", viewers: [{ name: "Lena", image: null }] });
    expect(parseStreamEvent("presence", "nope")).toBeNull();
    expect(parseStreamEvent("other", "{}")).toBeNull();
  });
});
