import { describe, expect, test } from "bun:test";
import { isRetryable, regionalKeyId } from "../../src/keys/kms-key-provider";

describe("kms key ids", () => {
  test("a multi-region key is read through the replica in the server's region", () => {
    expect(
      regionalKeyId(
        "arn:aws:kms:us-east-2:123456789012:key/mrk-1234abcd",
        "us-west-2"
      )
    ).toBe("arn:aws:kms:us-west-2:123456789012:key/mrk-1234abcd");
  });

  test("single-region keys and aliases are used as stored", () => {
    expect(
      regionalKeyId(
        "arn:aws:kms:us-east-2:123456789012:key/1234-abcd",
        "us-west-2"
      )
    ).toBe("arn:aws:kms:us-east-2:123456789012:key/1234-abcd");
    expect(regionalKeyId("alias/avazal-data", "us-west-2")).toBe(
      "alias/avazal-data"
    );
  });

  test("only errors that could pass on a retry are retried", () => {
    const named = (name: string) => Object.assign(new Error(name), { name });
    expect(isRetryable(named("ThrottlingException"))).toBe(true);
    expect(isRetryable(named("KMSInternalException"))).toBe(true);
    expect(isRetryable(new Error("socket hang up"))).toBe(true);
    expect(isRetryable(named("AccessDeniedException"))).toBe(false);
    expect(isRetryable(named("InvalidCiphertextException"))).toBe(false);
    expect(isRetryable(named("NotFoundException"))).toBe(false);
  });
});
