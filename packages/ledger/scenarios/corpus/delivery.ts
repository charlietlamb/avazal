import type { EventInput } from "../../src/event";
import type { Delivery } from "./scenario";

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
