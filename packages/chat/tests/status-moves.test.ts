import { describe, expect, test } from "bun:test";
import { ChatAccountStatus, WorkspaceStatus } from "@avazal/schema/chat/chat";
import {
  accountSourcesOf,
  canMoveAccount,
  canMoveWorkspace,
  workspaceSourcesOf,
} from "../src/domain/status-moves";

const pairs = <S extends string>(
  states: readonly S[],
  canMove: (from: S, to: S) => boolean
) =>
  states.flatMap((from) =>
    states.filter((to) => canMove(from, to)).map((to) => `${from}->${to}`)
  );

describe("chat workspace moves", () => {
  test("allows exactly the documented moves", () => {
    expect(pairs(WorkspaceStatus.literals, canMoveWorkspace).sort()).toEqual(
      [
        "connecting->disconnected",
        "connecting->live",
        "disconnected->connecting",
        "live->disconnected",
      ].sort()
    );
  });

  test("a disconnected workspace only goes live after reconnecting", () => {
    expect(workspaceSourcesOf("live")).toEqual(["connecting"]);
    expect(workspaceSourcesOf("connecting")).toEqual(["disconnected"]);
  });
});

describe("chat account moves", () => {
  test("allows exactly the documented moves", () => {
    expect(pairs(ChatAccountStatus.literals, canMoveAccount).sort()).toEqual(
      [
        "active->reauth",
        "active->revoked",
        "reauth->active",
        "reauth->revoked",
        "revoked->active",
      ].sort()
    );
  });

  test("only an active account can need reconnecting", () => {
    expect(accountSourcesOf("reauth")).toEqual(["active"]);
    expect(accountSourcesOf("revoked")).toEqual(["active", "reauth"]);
  });
});
