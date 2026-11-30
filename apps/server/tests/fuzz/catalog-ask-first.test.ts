import { describe, expect, test } from "bun:test";
import {
  agentOperations,
  personTools,
  publicOperations,
  triggerTools,
} from "@avazal/schema/public/catalog";

const ASK_FIRST = publicOperations().filter(({ askFirst }) => askFirst);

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

  test("AK-14: personTools is read plus inApp from the catalog, whatever askFirst says", () => {
    const withoutAskFirst = agentOperations().map((operation) => ({
      ...operation,
      askFirst: false,
    }));
    const byRisk = withoutAskFirst
      .filter(({ risk }) => risk === "read" || risk === "inApp")
      .map(({ name }) => name);
    expect(personTools().toSorted()).toEqual(byRisk.toSorted());
    const flipped = agentOperations().map((operation) => ({
      ...operation,
      askFirst: !operation.askFirst,
    }));
    expect(
      flipped
        .filter(({ risk }) => risk === "read" || risk === "inApp")
        .map(({ name }) => name)
        .toSorted()
    ).toEqual(personTools().toSorted());
  });

  test("AK-14: every inApp askFirst tool stays in personTools and the outward one stays out", () => {
    const inApp = ASK_FIRST.filter(({ risk }) => risk === "inApp");
    expect(namesOf(inApp).length).toBeGreaterThan(0);
    for (const name of namesOf(inApp)) {
      expect(personTools()).toContain(name);
    }
    for (const { name } of ASK_FIRST.filter(({ risk }) => risk === "outward")) {
      expect(personTools()).not.toContain(name);
    }
  });

  test("AK-14: no trigger run gets an askFirst tool", () => {
    for (const { name } of ASK_FIRST) {
      expect(triggerTools()).not.toContain(name);
    }
  });

  test("AK-14: a person-only operation never lands in personTools", () => {
    const personOnly = publicOperations().filter(
      ({ personOnly: only }) => only
    );
    expect(personOnly.length).toBeGreaterThan(0);
    for (const { name } of personOnly) {
      expect(personTools()).not.toContain(name);
    }
  });
});
