import { describe, expect, test } from "bun:test";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import {
  composeSession,
  composeWorkspace,
} from "@/ledger/queries/compose-session";

const settings: ServerOutput<"settings.get"> = {
  id: "org_autumn",
  name: "Autumn",
  role: "admin",
  person: "per_priya5",
};

const members: ServerOutput<"members.list"> = {
  items: [
    {
      personId: "per_charlie",
      name: "Charlie Lamb",
      email: "charlie@autumn.dev",
      role: "owner",
    },
    {
      personId: "per_priya5",
      name: "Priya Raman",
      email: "priya@autumn.dev",
      role: "admin",
      image: "https://example.com/priya.png",
    },
  ],
};

describe("composeSession", () => {
  test("takes the viewer's name and image from their member entry", () => {
    expect(composeSession(settings, members)).toEqual({
      person: {
        id: "per_priya5",
        name: "Priya Raman",
        image: "https://example.com/priya.png",
      },
      role: "admin",
      workspace: { id: "org_autumn", logo: null, name: "Autumn" },
    });
  });

  test("includes the saved workspace logo", () => {
    const logo = "https://example.com/autumn.png";
    const session = composeSession({ ...settings, logo }, members);
    expect(session.workspace.logo).toBe(logo);
  });

  test("omits the image when the member has none", () => {
    const session = composeSession(
      { ...settings, person: "per_charlie" },
      members
    );
    expect(session.person).toEqual({ id: "per_charlie", name: "Charlie Lamb" });
  });

  test("falls back to a neutral name when the viewer is not listed", () => {
    const session = composeSession(settings, { items: [] });
    expect(session.person.name).toBe("You");
  });
});

describe("composeWorkspace", () => {
  test("joins settings with the join-by-domain state", () => {
    const join = { canManage: true, domain: "autumn.dev", enabled: false };
    expect(composeWorkspace(settings, join)).toEqual({
      id: "org_autumn",
      join,
      logo: null,
      name: "Autumn",
    });
  });
});
