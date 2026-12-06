import { describe, expect, test } from "bun:test";
import { withLinkedImages } from "../../src/api/services/linked-images";
import type { IdentityJoin } from "../../src/schema/people-list";
import type { Members } from "../../src/schema/settings";

const member = (personId: string, image?: string) =>
  ({
    personId,
    name: "Ada",
    email: "ada@example.com",
    role: "owner",
    ...(image ? { image } : {}),
  }) as Members["items"][number];

const join = (personId: string, actor: string, applied = true) =>
  ({
    actor,
    personId,
    tier: "verified",
    confidence: 1,
    applied,
  }) as IdentityJoin;

describe("member images", () => {
  test("a member without a photo takes their linked GitHub avatar", () => {
    const { items } = withLinkedImages({ items: [member("per_a")] }, [
      join("per_a", "linear:user:1"),
      join("per_a", "github:user:ada"),
    ]);
    expect(items[0]?.image).toBe("https://github.com/ada.png?size=64");
  });

  test("a linked GitHub avatar wins over the account photo", () => {
    const { items } = withLinkedImages(
      { items: [member("per_a", "https://img/a.png")] },
      [join("per_a", "github:user:ada")]
    );
    expect(items[0]?.image).toBe("https://github.com/ada.png?size=64");
  });

  test("unapplied links leave the account photo", () => {
    const { items } = withLinkedImages(
      { items: [member("per_a", "https://img/a.png"), member("per_b")] },
      [
        join("per_a", "github:user:ada", false),
        join("per_b", "github:user:bo", false),
      ]
    );
    expect(items[0]?.image).toBe("https://img/a.png");
    expect(items[1]?.image).toBeUndefined();
  });
});
