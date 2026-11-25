import { expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { dataSchema, LINEAR_CALLS, runLinear, withFakeLinear } from "./linear";

test("Linear fake responses decode with the provider's own schemas", async () => {
  const failures = await withFakeLinear(async (fake) => {
    const found: string[] = [];
    for (const [operation, variables] of LINEAR_CALLS) {
      const data = await runLinear(fake, operation, await variables(fake));
      const decoded = Schema.decodeUnknownEither(dataSchema(operation))(data);
      if (Either.isLeft(decoded)) {
        found.push(`${operation.name}: ${decoded.left.message}`);
      }
    }
    return found;
  });
  expect(failures).toEqual([]);
});
