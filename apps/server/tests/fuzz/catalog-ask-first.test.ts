import { describe, expect, test } from "bun:test";
import {
  AGENT_OPERATIONS,
  PERSON_TOOLS,
  PUBLIC_OPERATIONS,
  TRIGGER_TOOLS,
} from "@avazal/schema/public/catalog";

const ASK_FIRST = PUBLIC_OPERATIONS.filter(({ askFirst }) => askFirst);

const namesOf = (operations: readonly { readonly name: string }[]) =>
  operations.map(({ name }) => name);

describe("askFirst catalog", () => {
  test("AK-14: the askFirst set is the known assistant and trigger tools, so the checks below are not vacuous", () => {
    expect(namesOf(ASK_FIRST).toSorted()).toEqual(
      [
        "settings_update",
        "tracking_send",
        "triggers_remove",
        "triggers_run_now",
        "triggers_set_enabled",
        "triggers_update",
      ].toSorted()
    );
  });

  test("AK-14: PERSON_TOOLS is read plus inApp from the catalog, whatever askFirst says", () => {
    const withoutAskFirst = AGENT_OPERATIONS.map((operation) => ({
      ...operation,
      askFirst: false,
    }));
    const byRisk = withoutAskFirst
      .filter(({ risk }) => risk === "read" || risk === "inApp")
      .map(({ name }) => name);
    expect(PERSON_TOOLS.toSorted()).toEqual(byRisk.toSorted());
    const flipped = AGENT_OPERATIONS.map((operation) => ({
      ...operation,
      askFirst: !operation.askFirst,
    }));
    expect(
      flipped
        .filter(({ risk }) => risk === "read" || risk === "inApp")
        .map(({ name }) => name)
        .toSorted()
    ).toEqual(PERSON_TOOLS.toSorted());
  });

  test("AK-14: every inApp askFirst tool stays in PERSON_TOOLS and the outward one stays out", () => {
    const inApp = ASK_FIRST.filter(({ risk }) => risk === "inApp");
    expect(namesOf(inApp).length).toBeGreaterThan(0);
    for (const name of namesOf(inApp)) {
      expect(PERSON_TOOLS).toContain(name);
    }
    for (const { name } of ASK_FIRST.filter(({ risk }) => risk === "outward")) {
      expect(PERSON_TOOLS).not.toContain(name);
    }
  });

  test("AK-14: no trigger run gets an askFirst tool", () => {
    for (const { name } of ASK_FIRST) {
      expect(TRIGGER_TOOLS).not.toContain(name);
    }
  });

  test("AK-14: a person-only operation never lands in PERSON_TOOLS", () => {
    const personOnly = PUBLIC_OPERATIONS.filter(({ personOnly: only }) => only);
    expect(personOnly.length).toBeGreaterThan(0);
    for (const { name } of personOnly) {
      expect(PERSON_TOOLS).not.toContain(name);
    }
  });
});
