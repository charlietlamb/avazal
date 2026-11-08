import { describe, expect, test } from "bun:test";
import { OutboxStatus } from "@avazal/schema/mail/sending/outbox";
import {
  canMoveOutbox,
  outboxSourcesOf,
} from "../../src/domain/outbox/outbox-moves";

describe("outbox moves", () => {
  test("allows exactly the documented moves", () => {
    const moves = OutboxStatus.literals.flatMap((from) =>
      OutboxStatus.literals
        .filter((to) => canMoveOutbox(from, to))
        .map((to) => `${from}->${to}`)
    );
    expect(moves).toEqual([
      "scheduled->sending",
      "scheduled->cancelled",
      "sending->scheduled",
      "sending->sending",
      "sending->sent",
      "sending->failed",
    ]);
  });

  test("sent, failed and cancelled are terminal", () => {
    for (const settled of ["sent", "failed", "cancelled"] as const) {
      expect(
        OutboxStatus.literals.filter((to) => canMoveOutbox(settled, to))
      ).toEqual([]);
    }
  });

  test("only a running send settles", () => {
    expect(outboxSourcesOf("sent")).toEqual(["sending"]);
    expect(outboxSourcesOf("failed")).toEqual(["sending"]);
    expect(outboxSourcesOf("cancelled")).toEqual(["scheduled"]);
  });
});
