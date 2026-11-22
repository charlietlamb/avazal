import { afterEach, describe, expect, test } from "bun:test";
import { readTriggers, sendTrigger } from "./demo-triggers";

let server: ReturnType<typeof Bun.serve> | null = null;

const serve = (handle: (request: Request) => Response | Promise<Response>) => {
  server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: handle });
  return `http://127.0.0.1:${server.port}`;
};

afterEach(() => {
  server?.stop(true);
  server = null;
});

describe("readTriggers", () => {
  test("reads the scenarios with the selected one and whether it plays", async () => {
    const apiUrl = serve(() =>
      Response.json({
        scenarios: [
          { name: "investor", label: "Investor follow-up", steps: 4 },
          { name: "escalation", label: "Customer escalation", steps: 4 },
        ],
        state: {
          scenario: "escalation",
          position: 1,
          steps: 4,
          playing: true,
          log: [],
        },
      })
    );
    expect(await readTriggers(apiUrl)).toEqual({
      scenarios: [
        { name: "investor", label: "Investor follow-up" },
        { name: "escalation", label: "Customer escalation" },
      ],
      active: "escalation",
      playing: true,
    });
  });

  test("is null for a body it does not recognise", async () => {
    const apiUrl = serve(() => Response.json([{ name: "Hiring" }]));
    expect(await readTriggers(apiUrl)).toBeNull();
  });

  test("is null while the trigger API is not there", async () => {
    const apiUrl = serve(() => new Response("missing", { status: 404 }));
    expect(await readTriggers(apiUrl)).toBeNull();
  });
});

test("sendTrigger posts to the trigger route", async () => {
  const seen: [string, string][] = [];
  const apiUrl = serve(async (request) => {
    seen.push([new URL(request.url).pathname, await request.text()]);
    return Response.json({ ok: true });
  });
  await sendTrigger(apiUrl, "next");
  await sendTrigger(apiUrl, "scenario", { name: "Hiring" });
  expect(seen).toEqual([
    ["/api/dev/demo/next", "{}"],
    ["/api/dev/demo/scenario", '{"name":"Hiring"}'],
  ]);
});
