import { expect, test } from "bun:test";
import {
  ActivityPage,
  MessagePage,
  PagesResponse,
  SidebarPage,
  ThreadPage,
  ThreadPagesResponse,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import { Arbitrary, FastCheck as fc, Schema } from "effect";
import { trustedEncoder } from "./trusted-json";

const schemas: Readonly<Record<string, Schema.Schema.AnyNoContext>> = {
  ActivityPage,
  MessagePage,
  PagesResponse,
  SidebarPage,
  ThreadPage,
  ThreadPagesResponse,
  ThreadsPage,
};

for (const [name, schema] of Object.entries(schemas)) {
  test(`${name} encodes to the same JSON as Effect Schema`, () => {
    const trusted = trustedEncoder(schema);
    const effect = Schema.encodeSync(schema);
    fc.assert(
      fc.property(Arbitrary.make(schema), (value) => {
        expect(JSON.stringify(trusted(value))).toBe(
          JSON.stringify(effect(value))
        );
      }),
      { numRuns: 40, seed: 1 }
    );
  }, 30_000);
}

test("properties the schema does not declare stay out of the response", () => {
  const [page] = fc.sample(Arbitrary.make(MessagePage), {
    numRuns: 1,
    seed: 2,
  });
  if (page === undefined) {
    throw new Error("no sample");
  }
  const leaky = {
    ...page,
    sealedKey: "secret",
    conversation: { ...page.conversation, rowSecret: "secret" },
  };
  expect(JSON.stringify(trustedEncoder(MessagePage)(leaky))).toBe(
    JSON.stringify(Schema.encodeSync(MessagePage)(page))
  );
});
