import type { DemoArgs } from "@avazal/schema/dev/demo-triggers";
import { Effect, Schema } from "effect";

export class DemoTriggerFailed extends Schema.TaggedError<DemoTriggerFailed>()(
  "DemoTriggerFailed",
  { reason: Schema.String }
) {}

export const required = (args: DemoArgs, key: string) => {
  const value = args[key];
  return value === undefined || value === ""
    ? Effect.fail(new DemoTriggerFailed({ reason: `missing --${key}` }))
    : Effect.succeed(value);
};
