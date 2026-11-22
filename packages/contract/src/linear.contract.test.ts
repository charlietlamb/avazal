import { expect, test } from "bun:test";
import { compare, type Drift, report } from "./compare";
import {
  dataSchema,
  LINEAR_CALLS,
  type LinearSide,
  runLinear,
  withFakeLinear,
} from "./linear";

const realKey = process.env.LINEAR_CONTRACT_API_KEY;

test.skipIf(!realKey)(
  "the Linear fake matches the real GraphQL API the app decodes",
  async () => {
    const real: LinearSide = {
      api: "https://api.linear.app",
      authorization: realKey ?? "",
    };
    const drifts = await withFakeLinear(async (fake) => {
      const results: Drift[] = [];
      for (const [operation, variables] of LINEAR_CALLS) {
        results.push(
          compare(
            `linear ${operation.name}`,
            dataSchema(operation),
            await runLinear(real, operation, await variables(real)),
            await runLinear(fake, operation, await variables(fake))
          )
        );
      }
      return results;
    });
    report(drifts);
    expect(
      drifts.filter(
        (drift) => drift.realDecodes !== null || drift.fakeDecodes !== null
      )
    ).toEqual([]);
  }
);
