import { readFile, writeFile } from "node:fs/promises";
import type { DeviceCli } from "@avazal/schema/agents/connections/access";
import { DeviceRegistration } from "@avazal/schema/agents/devices/device";
import {
  DEVICE_COMMAND_EVENT,
  type DeviceCommand,
  DeviceCommandResult,
  DeviceRunEvents,
  decodeDeviceCommand,
} from "@avazal/schema/agents/devices/device-command";
import { devicePath } from "@avazal/schema/agents/devices/devices-api";
import { AgentDeviceId, type AgentRunId } from "@avazal/schema/agents/runs/ids";
import { sseFeed } from "@avazal/schema/http/sse-feed";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import {
  Duration,
  Effect,
  Fiber,
  Option,
  PubSub,
  Schedule,
  Schema,
  Stream,
} from "effect";
import { absorbCookies, apiHeaders } from "../auth/api-session";
import type { CookieJar } from "../auth/cookie-jar";
import { type Checkout, detect } from "./detect";
import { type CloudStatus, makeDispatch } from "./dispatch";
import type { RunCli } from "./run-cli";

export interface DeviceOptions {
  readonly apiUrl: string;
  readonly idFile: string;
  readonly jar: Promise<CookieJar>;
  readonly name: string;
  readonly roots: readonly string[];
  readonly run: RunCli;
  readonly statusEvery: Duration.Duration;
}

const REDETECT_EVERY = Duration.minutes(10);
const FOCUS_SETTLE = Duration.seconds(30);

const decodeId = Schema.decodeUnknownOption(AgentDeviceId);
const encodeRegistration = Schema.encodeSync(DeviceRegistration);
const encodeResult = Schema.encodeSync(DeviceCommandResult);
const encodeEvents = Schema.encodeSync(DeviceRunEvents);

const deviceIdIn = async (file: string) => {
  const saved = decodeId((await readFile(file, "utf8").catch(() => "")).trim());
  if (Option.isSome(saved)) {
    return saved.value;
  }
  const id = Effect.runSync(makeBrandedId(AgentDeviceId, "adev"));
  await writeFile(file, id);
  return id;
};

export const startDevice = (options: DeviceOptions) => {
  const deviceId = deviceIdIn(options.idFile);
  const wakes = Effect.runSync(PubSub.unbounded<void>());
  let checkouts: readonly Checkout[] = [];
  let detectedAt = 0;
  const dispatch = makeDispatch(options.run, () => checkouts);

  const call = async (path: string, init: RequestInit = {}) => {
    const jar = await options.jar;
    const response = await fetch(new URL(path, options.apiUrl), {
      ...init,
      headers: {
        ...apiHeaders(jar),
        "content-type": "application/json",
        ...init.headers,
      },
      cache: "no-store",
    });
    absorbCookies(jar, response);
    return response;
  };

  const post = async (path: string, body: unknown) => {
    const response = await call(path, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`${path} answered ${response.status}`);
    }
  };

  const register = async () => {
    const id = await deviceId;
    detectedAt = Date.now();
    const found = await detect(options.run, options.roots);
    checkouts = found.checkouts;
    const response = await call(devicePath(id), {
      method: "PUT",
      body: JSON.stringify(
        encodeRegistration({ name: options.name, clis: found.clis })
      ),
    });
    if (!response.ok) {
      throw new Error(`device registration answered ${response.status}`);
    }
    return id;
  };

  const connect = async (_lastEventId: string | null, signal: AbortSignal) => {
    const id = await register();
    return call(`${devicePath(id)}/commands`, {
      headers: { accept: "text/event-stream" },
      signal,
    });
  };

  const report = (runId: AgentRunId, status: CloudStatus) =>
    Effect.promise(async () =>
      post(
        `${devicePath(await deviceId)}/runs/${encodeURIComponent(runId)}/events`,
        encodeEvents({
          events: [
            {
              _tag: "StateChanged",
              state: status.state,
              detail: status.detail,
            },
          ],
        })
      )
    );

  const follow = (runId: AgentRunId, cli: DeviceCli, sessionId: string) =>
    Effect.promise(() => dispatch.status(cli, sessionId)).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.succeed(false),
          onSome: (status) => Effect.as(report(runId, status), status.final),
        })
      ),
      Effect.orElseSucceed(() => false),
      Effect.repeat({
        schedule: Schedule.spaced(options.statusEvery),
        until: (final) => final,
      })
    );

  const handle = (command: DeviceCommand) =>
    Effect.gen(function* () {
      const result = yield* Effect.tryPromise(() =>
        dispatch.run(command.payload)
      ).pipe(
        Effect.orElseSucceed(
          (): DeviceCommandResult => ({
            _tag: "Failed",
            message: "This Mac couldn't run the agent.",
          })
        )
      );
      const id = yield* Effect.promise(() => deviceId);
      yield* Effect.tryPromise(() =>
        post(
          `${devicePath(id)}/commands/${encodeURIComponent(command.id)}/done`,
          encodeResult(result)
        )
      );
      const { payload, runId } = command;
      if (
        result._tag === "Started" &&
        runId !== null &&
        dispatch.follows(payload.cli)
      ) {
        yield* follow(runId, payload.cli, result.sessionId);
      }
    }).pipe(
      Effect.catchAllCause((cause) =>
        Effect.logWarning("device command failed", cause)
      )
    );

  const fiber = Effect.runFork(
    sseFeed(
      { connect, wake: Stream.fromPubSub(wakes) },
      { event: DEVICE_COMMAND_EVENT, decode: decodeDeviceCommand }
    ).pipe(
      Stream.mapEffect(handle, { concurrency: "unbounded", unordered: true }),
      Stream.runDrain
    )
  );

  const redetect = () => {
    if (Date.now() - detectedAt < Duration.toMillis(FOCUS_SETTLE)) {
      return;
    }
    register().catch((error: unknown) =>
      console.error(`device detection failed: ${String(error)}`)
    );
  };

  const timer = setInterval(redetect, Duration.toMillis(REDETECT_EVERY));

  return {
    redetect,
    wake: () => Effect.runSync(PubSub.publish(wakes, undefined)),
    stop: () => {
      clearInterval(timer);
      Effect.runFork(Fiber.interrupt(fiber));
    },
  };
};
