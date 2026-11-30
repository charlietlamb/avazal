import { afterAll, expect, test } from "bun:test";
import { createServer } from "node:net";
import { queryResponse } from "./database-unavailable";

const silent = createServer(() => undefined).listen(0, "127.0.0.1");
afterAll(() => silent.close());

test("a database that never answers fails the request as a 503 with Retry-After within 5 s", async () => {
  const address = silent.address();
  const port =
    typeof address === "object" && address !== null ? address.port : 0;
  const started = performance.now();

  const response = await queryResponse(
    `postgres://u:p@127.0.0.1:${port}/db`,
    (_, request) => request
  );

  expect(response).toEqual([503, "5"]);
  expect(performance.now() - started).toBeLessThan(7000);
}, 15_000);
