import { describe, expect, test } from "bun:test";
import {
  ledgerConditionField,
  ledgerConditionForDraft,
} from "./ledger-condition";

describe("Ledger condition draft", () => {
  test("does not offer or save a new condition without execution support", () => {
    const field = ledgerConditionField(false, undefined);
    expect(field).toEqual({ mode: "hidden" });
    expect(ledgerConditionForDraft(field, "Add a condition")).toEqual({});
  });

  test("shows an existing condition read-only and preserves it on unrelated edits", () => {
    const condition = "Only when the test suite passes";
    const field = ledgerConditionField(false, condition);
    expect(field).toEqual({ mode: "readOnly", value: condition });
    expect(ledgerConditionForDraft(field, undefined)).toEqual({ condition });
    expect(ledgerConditionForDraft(field, "")).toEqual({ condition });
    expect(ledgerConditionForDraft(field, "New condition")).toEqual({
      condition,
    });
  });

  test("adds, preserves, or deliberately clears a supported condition", () => {
    const fresh = ledgerConditionField(true, undefined);
    expect(fresh).toEqual({ mode: "editable", value: "" });
    expect(ledgerConditionForDraft(fresh, undefined)).toEqual({});
    expect(ledgerConditionForDraft(fresh, "  New condition  ")).toEqual({
      condition: "New condition",
    });

    const condition = "Original condition";
    const existing = ledgerConditionField(true, condition);
    expect(ledgerConditionForDraft(existing, undefined)).toEqual({ condition });
    expect(ledgerConditionForDraft(existing, "  ")).toEqual({});
  });
});
