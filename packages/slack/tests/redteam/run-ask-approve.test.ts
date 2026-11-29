import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { operationNamed } from "@avazal/schema/public/catalog";
import { Option } from "effect";

interface Button {
  readonly action_id?: string;
  readonly value?: string;
}

interface Block {
  readonly elements?: readonly Button[];
}

const fixture = JSON.parse(
  readFileSync(
    join(import.meta.dir, "../../fixtures/blocks/dm-run-needs-you.json"),
    "utf8"
  )
) as { readonly blocks: readonly Block[] };

const buttonCall = (actionId: string) => {
  const button = fixture.blocks
    .flatMap((block) => block.elements ?? [])
    .find((element) => element.action_id === actionId);
  return JSON.parse(button?.value ?? "null") as unknown;
};

describe("red team BD-013: Approve on a run's ask decides the ask", () => {
  test.failing("Approve calls asks_decide with the ask id, not the stored action", () => {
    expect(buttonCall("Call:approve")).toEqual({
      _tag: "Call",
      action: {
        tool: "asks_decide",
        input: { askId: "aask_csv_export", decision: "approved" },
      },
    });
  });

  test.failing("asks_decide is a catalog operation", () => {
    expect(Option.isSome(operationNamed("asks_decide"))).toBe(true);
  });

  test("Deny already decides the same ask", () => {
    expect(buttonCall("Call:deny")).toEqual({
      _tag: "Call",
      action: {
        tool: "asks_decide",
        input: { askId: "aask_csv_export", decision: "dismissed" },
      },
    });
  });
});
