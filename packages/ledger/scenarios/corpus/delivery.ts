import type { EventInput } from "../../src/event";
import type { Delivery, ScenarioStep } from "./scenario";

export const at = (day: number, time: string) =>
  `2026-11-${String(day).padStart(2, "0")}T${time}:00Z`;

export const deliver = (
  id: string,
  source: Delivery["source"],
  input: EventInput,
  webhook?: Delivery["webhook"]
): Delivery => ({
  kind: "deliver",
  id,
  source,
  input: { ...input, idempotencyKey: `${input.subject}/${id}` },
  ...(webhook ? { webhook } : {}),
  expected: "created",
});

export const timelineProbe = (
  id: string,
  personId: string,
  subjects: readonly string[]
): Extract<ScenarioStep, { kind: "page" }> => ({
  kind: "page",
  id,
  view: "timeline",
  personId,
  limit: 10,
  expect: { subjects, hasMore: false },
});
