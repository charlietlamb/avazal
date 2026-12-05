import { describe, expect, test } from "bun:test";
import {
  mockServerTransport,
  mockTransport,
} from "@/ledger/api/mock/mock-transport";

describe("mock transport", () => {
  test("pages through every event with a cursor", async () => {
    const first = await mockTransport("events.search", { limit: 50 });
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).toBe("50");

    const second = await mockTransport("events.search", {
      limit: 50,
      cursor: first.nextCursor ?? undefined,
    });
    const ids = new Set([...first.items, ...second.items].map((e) => e.id));
    expect(ids.size).toBe(100);
  });

  test("filters events by source kind", async () => {
    const { items: sources } = await mockTransport("sources.list", {});
    const slack = new Set(
      sources.filter((s) => s.kind === "slack").map((s) => s.id)
    );
    const { items } = await mockTransport("events.search", {
      sources: ["slack"],
      limit: 100,
    });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((event) => slack.has(event.sourceId))).toBe(true);
  });

  test("returns a chain with its linked items and ref basis", async () => {
    const chain = await mockTransport("chains.get", { id: "ENG-412" });
    expect(chain.items.length).toBeGreaterThan(0);
    expect(chain.refs.every((ref) => ref.to === "linear:ENG-412")).toBe(true);
    expect(chain.truncated).toBe(false);
  });

  test("creates a source that the list then includes", async () => {
    const created = await mockTransport("sources.create", {
      kind: "sentry",
      name: "Sentry",
    });
    const { items } = await mockTransport("sources.list", {});
    expect(items.map((source) => source.id)).toContain(created.id);
  });

  test("create and rotate return the plaintext secret behind the hint", async () => {
    const created = await mockTransport("sources.create", {
      kind: "webhook",
      name: "Deploys",
    });
    expect(created.secret.startsWith("whsec_")).toBe(true);
    expect(created.secret.endsWith(created.webhook?.secretHint ?? "")).toBe(
      true
    );
    const rotated = await mockTransport("sources.rotateSecret", {
      id: created.id,
    });
    expect(rotated.secret).not.toBe(created.secret);
    expect(rotated.secret.endsWith(rotated.webhook?.secretHint ?? "")).toBe(
      true
    );
  });

  test("serves members in the shape the ledger API returns", async () => {
    const { items } = await mockServerTransport("members.list", {});
    expect(items[0]).toEqual({
      personId: "per_charlie",
      name: "Charlie Lamb",
      email: "charlie@autumn.dev",
      role: "owner",
    });
  });

  test("rejects an unknown id", async () => {
    await expect(mockTransport("chains.get", { id: "nope" })).rejects.toThrow();
  });
});
