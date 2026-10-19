import { describe, expect, test } from "bun:test";
import { makeSendGate } from "@/mail/send-gate";

describe("makeSendGate", () => {
  test("a second send while the first is in flight never starts", async () => {
    const gate = makeSendGate();
    const started: string[] = [];
    let finish: () => void = () => undefined;
    const first = gate.run(() => {
      started.push("first");
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    const second = gate.run(() => {
      started.push("second");
      return Promise.resolve();
    });
    finish();

    expect([await first, await second]).toEqual([true, false]);
    expect(started).toEqual(["first"]);
  });

  test("opens again after a failed send so the user can retry", async () => {
    const gate = makeSendGate();
    const failed = await gate
      .run(() => Promise.reject(new Error("offline")))
      .catch((error: Error) => error.message);

    expect(failed).toBe("offline");
    expect(await gate.run(() => Promise.resolve())).toBe(true);
  });
});
