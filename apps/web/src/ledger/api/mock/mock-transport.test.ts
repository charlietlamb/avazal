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
    const work = await mockServerTransport("work.get", { ref: "ENG-412" });
    expect(work.events.length).toBeGreaterThan(0);
    expect(work.links.every((link) => link.to === "linear:ENG-412")).toBe(true);
    expect(work.eventCount).toBe(work.events.length);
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

  test("serves the viewer's settings with the id of a listed member", async () => {
    const settings = await mockServerTransport("settings.get", {});
    const { items } = await mockServerTransport("members.list", {});
    expect(settings.name).toBe("Autumn");
    expect(settings.role).toBe("owner");
    expect(items.map((member) => member.personId)).toContain(settings.person);
  });

  test("renaming the user renames their member entry", async () => {
    await mockTransport("auth.updateUser", { name: "Charlie L." });
    const { items } = await mockServerTransport("members.list", {});
    expect(
      items.find((member) => member.personId === "per_charlie")?.name
    ).toBe("Charlie L.");
  });

  test("cancelling an invite removes it from the list", async () => {
    await mockTransport("invites.cancel", { id: "inv_lena" });
    const { items } = await mockTransport("invites.list", {});
    expect(items.map((invite) => invite.id)).not.toContain("inv_lena");
  });

  test("rejects an unknown id", async () => {
    await expect(
      mockServerTransport("work.get", { ref: "nope" })
    ).rejects.toThrow();
  });
});
