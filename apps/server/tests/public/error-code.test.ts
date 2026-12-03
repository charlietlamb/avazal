import { expect, test } from "bun:test";
import { addPublicErrorCode } from "../../src/public/error-code";

test("REST errors retain their message, metadata, status and headers", async () => {
  const body = { _tag: "InvalidId", message: "Invalid ID", id: "unknown" };
  const response = await addPublicErrorCode(
    Response.json(body, {
      status: 400,
      headers: { "content-length": "53", "x-trace-id": "trace" },
    })
  );
  expect(response.status).toBe(400);
  expect(response.headers.get("x-trace-id")).toBe("trace");
  expect(response.headers.get("content-length")).toBeNull();
  expect(await response.json()).toEqual({ ...body, code: "InvalidId" });
});

test("successes and legacy errors without a tag or message are not rewritten", async () => {
  const tagged = { _tag: "Thing", message: "A thing" };
  for (const original of [
    Response.json(tagged),
    Response.json({ _tag: "FeatureOff", feature: "test" }, { status: 403 }),
    Response.json({ error: "Server busy" }, { status: 503 }),
    Response.json({ ...tagged, code: "existing" }, { status: 400 }),
    new Response(null, { status: 404 }),
    new Response("upstream text", { status: 502 }),
    new Response("not JSON", {
      status: 502,
      headers: { "content-type": "application/json" },
    }),
  ]) {
    expect(await addPublicErrorCode(original)).toBe(original);
    expect(original.bodyUsed).toBe(false);
  }
});
