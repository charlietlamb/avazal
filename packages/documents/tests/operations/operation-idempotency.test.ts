import { expect, test } from "bun:test";
import { idempotencyDigest } from "../../src/operations/operation-idempotency";

test("idempotency digests keep their stored value", () => {
  expect(idempotencyDigest("org_1", "doc_1", "usr_1", "key")).toBe(
    "ea05bb067e7c3ddc5004eb955079eb83999c42a4d5a98c70e981a17e6ba5aa18"
  );
});
