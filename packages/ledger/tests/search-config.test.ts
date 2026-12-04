import { expect, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { searchSecret } from "../src/postgres/store";

test("requires an explicit nonempty ledger search key", async () => {
  for (const values of [new Map(), new Map([["LEDGER_SEARCH_KEY", ""]])]) {
    const result = await Effect.runPromise(
      Effect.either(searchSecret).pipe(
        Effect.withConfigProvider(ConfigProvider.fromMap(values))
      )
    );
    expect(result._tag).toBe("Left");
  }
});
