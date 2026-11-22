import {
  DEMO_PATHS,
  DemoCatalogue,
  DemoError,
  DemoEvent,
  DemoFired,
  DemoStoryStarted,
} from "@avazal/schema/dev/demo-triggers";
import { Either, Schema } from "effect";

const SERVER = `http://127.0.0.1:${process.env.DEMO_SERVER_PORT ?? "3041"}`;

const USAGE = `usage:
  bun run demo:trigger --list
  bun run demo:trigger <event> [--preset name] [--from … --subject … --body … --channel … --text … --thread … --emoji … --seconds … --name …]
  bun run demo:trigger story <name>`;

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const post = async <A, I>(
  path: string,
  schema: Schema.Schema<A, I>,
  body: unknown
) => {
  const response = await fetch(`${SERVER}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() =>
    fail(`demo server unreachable at ${SERVER}; run bun run demo:up`)
  );
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = Schema.decodeUnknownEither(DemoError)(payload);
    return fail(
      Either.isRight(error) ? error.right.error : `HTTP ${response.status}`
    );
  }
  return Schema.decodeUnknownSync(schema)(payload);
};

const flags = (argv: readonly string[]) => {
  const parsed: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || value === undefined) {
      return fail(USAGE);
    }
    parsed[key.slice(2)] = value;
  }
  return parsed;
};

const list = async () => {
  const { events, stories } = await post(
    DEMO_PATHS.catalogue,
    DemoCatalogue,
    {}
  );
  for (const { event, label, fields, presets } of events) {
    console.log(`${event}  ${label}  [--${fields.join(" --")}]`);
    for (const preset of presets) {
      console.log(`  --preset ${preset.name.padEnd(22)} ${preset.label}`);
    }
  }
  console.log("\nstories");
  for (const story of stories) {
    console.log(`  ${story.name.padEnd(24)} ${story.label}`);
  }
};

const story = async (name: string | undefined) => {
  const started = await post(DEMO_PATHS.story, DemoStoryStarted, {
    story: name ?? fail(USAGE),
  });
  console.log(
    `story ${started.story}: ${started.steps} steps over ${started.durationMs / 1000}s`
  );
};

const trigger = async (event: string, argv: readonly string[]) => {
  if (!Schema.is(DemoEvent)(event)) {
    return fail(`unknown event "${event}"\n${USAGE}`);
  }
  const { preset, ...args } = flags(argv);
  const fired = await post(DEMO_PATHS.trigger, DemoFired, {
    event,
    ...(preset === undefined ? {} : { preset }),
    ...(Object.keys(args).length === 0 ? {} : { args }),
  });
  console.log(`fired ${fired.summary}`);
};

const [command, ...rest] = process.argv.slice(2);
if (command === undefined || command === "--help") {
  console.log(USAGE);
} else if (command === "--list") {
  await list();
} else if (command === "story") {
  await story(rest[0]);
} else {
  await trigger(command, rest);
}
