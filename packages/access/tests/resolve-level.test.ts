import { describe, expect, it } from "bun:test";
import { Option } from "effect";
import { capFor, resolveLevel, scopeCap } from "../src/domain/resolve-level";
import { agentOf, guestOf, memberOf } from "./principals";

const some = Option.some;
const none = Option.none();

describe("resolveLevel", () => {
  it("takes the highest of native and granted", () => {
    expect(
      resolveLevel(
        { native: some("view"), granted: some("reply") },
        some("manage")
      )
    ).toEqual(some("reply"));
    expect(
      resolveLevel(
        { native: some("manage"), granted: some("view") },
        some("manage")
      )
    ).toEqual(some("manage"));
  });

  it("uses whichever source exists", () => {
    expect(
      resolveLevel({ native: none, granted: some("view") }, some("manage"))
    ).toEqual(some("view"));
    expect(
      resolveLevel({ native: some("reply"), granted: none }, some("manage"))
    ).toEqual(some("reply"));
  });

  it("caps at the principal's ceiling", () => {
    expect(
      resolveLevel({ native: some("manage"), granted: none }, some("view"))
    ).toEqual(some("view"));
  });

  it("sees nothing without a source or without a ceiling", () => {
    expect(
      resolveLevel({ native: none, granted: none }, some("manage"))
    ).toEqual(none);
    expect(
      resolveLevel({ native: some("manage"), granted: none }, none)
    ).toEqual(none);
  });
});

describe("caps", () => {
  it("a member is uncapped", () => {
    expect(capFor(memberOf("usr_a"), "MailThread")).toEqual(some("manage"));
  });

  it("an agent is capped by its scopes for the kind", () => {
    expect(capFor(agentOf("usr_a", ["messages:read"]), "MailThread")).toEqual(
      some("view")
    );
    expect(
      capFor(agentOf("usr_a", ["messages:read", "messages:send"]), "MailThread")
    ).toEqual(some("reply"));
    expect(
      capFor(agentOf("usr_a", ["messages:read"]), "ChatConversation")
    ).toEqual(some("view"));
    expect(capFor(agentOf("usr_a", ["events:read"]), "ChatConversation")).toEqual(
      none
    );
    expect(scopeCap(["people:write"], "Contact")).toEqual(some("manage"));
  });

  it("a guest can never manage", () => {
    expect(capFor(guestOf("usr_g"), "ChatConversation")).toEqual(some("reply"));
  });
});
