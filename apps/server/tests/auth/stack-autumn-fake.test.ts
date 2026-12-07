import { expect, test } from "bun:test";
import { makeAutumnFake } from "../../scripts/e2e/stack-autumn-fake";

const request = (path: string, body?: unknown) =>
  new Request(`http://autumn.test${path}`, {
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("entity lookups return a typed 404 without provisioning", async () => {
  const autumn = makeAutumnFake();
  for (const lookup of [
    request("/v1/customers/org/entities/alice"),
    request("/v1/entities.get", {
      customer_id: "org",
      entity_id: "alice",
    }),
  ]) {
    const response = await autumn(lookup);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: "entity_not_found" });
  }
});

test.each([
  "rest",
  "rpc",
])("%s entities persist and remain isolated between customers", async (style) => {
  const autumn = makeAutumnFake();
  const entity = { id: "alice", name: "Alice", feature_id: "seats" };
  const created = await autumn(
    style === "rest"
      ? request("/v1/customers/org/entities", entity)
      : request("/v1/entities.create", { customer_id: "org", ...entity })
  );
  expect(await created.json()).toEqual(entity);
  const found = await autumn(request("/v1/customers/org/entities/alice"));
  expect(await found.json()).toEqual(entity);
  const rpc = await autumn(
    request("/v1/entities.get", { customer_id: "org", entity_id: "alice" })
  );
  expect(await rpc.json()).toEqual(entity);
  const other = await autumn(request("/v1/customers/other/entities/alice"));
  expect(other.status).toBe(404);
});

test("denied features fail checks for that customer until cleared", async () => {
  const autumn = makeAutumnFake();
  const allowed = async (customer: string, feature: string) =>
    (
      await (
        await autumn(
          request("/v1/check", { customer_id: customer, feature_id: feature })
        )
      ).json()
    ).allowed;
  await autumn(
    request("/e2e/deny", { customer_id: "org", feature_id: ["gmail"] })
  );
  expect(await allowed("org", "gmail")).toBe(false);
  expect(await allowed("org", "chat")).toBe(true);
  expect(await allowed("other", "gmail")).toBe(true);
  await autumn(request("/e2e/deny", { customer_id: "org" }));
  expect(await allowed("org", "gmail")).toBe(true);
});

test("entity creation validates its schema", async () => {
  const autumn = makeAutumnFake();
  await expect(
    autumn(request("/v1/customers/org/entities", { feature_id: "seats" }))
  ).rejects.toThrow();
});
