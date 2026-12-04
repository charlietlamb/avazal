import { afterEach, expect, spyOn, test } from "bun:test";
import { type AppErrorTag, toAppError } from "@/errors/app-error";
import { linkAcrossOrigins } from "@/lib/auth/auth-linking";

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => fetchSpy.mockReset());

const LINK = { callbackPath: "/w/chat", errorPath: "/w/chat" };

test.each<[number, AppErrorTag]>([
  [401, "Unauthorized"],
  [429, "RateLimited"],
  [500, "ServerError"],
])("a %d link ticket keeps its status", async (status, tag) => {
  fetchSpy.mockResolvedValue(new Response(null, { status }));
  const error = await linkAcrossOrigins("slack", LINK).catch(
    (cause: unknown) => cause
  );
  expect(toAppError(error)._tag).toBe(tag);
});

test("the ticket request posts the link as JSON", async () => {
  fetchSpy.mockResolvedValue(new Response(null, { status: 500 }));
  await linkAcrossOrigins("slack", { ...LINK, scopes: ["chat:write"] }).catch(
    () => undefined
  );
  const [, init] = fetchSpy.mock.calls[0] ?? [];
  expect(init?.method).toBe("POST");
  expect(JSON.parse(String(init?.body))).toEqual({
    providerId: "slack",
    scopes: ["chat:write"],
    callbackPath: "/w/chat",
    errorPath: "/w/chat",
    returnTo: "web",
  });
});
