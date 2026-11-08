import { expect, test } from "bun:test";
import { Transient } from "@avazal/schema/providers/errors";
import { Effect, Logger } from "effect";
import { unreachable } from "../src/http/api-errors";

test("an unreachable dependency fails as ServerUnreachable and logs the provider error", () => {
  const lines: string[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  const error = Effect.runSync(
    unreachable("Calendar is not reachable")(
      new Transient({ reason: "calendar responded 503" })
    ).pipe(Effect.flip, Effect.provide(capture))
  );
  expect(error).toMatchObject({
    _tag: "ServerUnreachable",
    message: "Calendar is not reachable",
  });
  const logged = lines.join("\n");
  expect(logged).toContain("level=WARN");
  expect(logged).toContain("tag=Transient");
  expect(logged).toContain("calendar responded 503");
});
