const SERVER = `http://127.0.0.1:${process.env.DEMO_SERVER_PORT ?? "3041"}`;
const API = `${SERVER}/api/dev/demo`;

const USAGE = `usage: bun run demo:trigger <command>

  next                 fire the next event in the active scenario, or a fresh email
  story <name>         pick a scenario and play it from the start
  scenario <name>      pick a scenario and rewind it
  play [intervalMs]    auto-play the rest of the active scenario
  stop                 stop auto-play
  state                show the active scenario and recent events
  --list               list presets and scenarios
  <preset>             fire a preset`;

interface Preset {
  readonly kind: string;
  readonly label: string;
  readonly name: string;
  readonly surface: string;
}

interface Scenario {
  readonly label: string;
  readonly name: string;
  readonly steps: number;
}

interface State {
  readonly log: readonly {
    readonly error: string | null;
    readonly label: string;
  }[];
  readonly playing: boolean;
  readonly position: number;
  readonly scenario: string | null;
  readonly steps: number;
}

const call = async <A>(
  method: "GET" | "POST",
  path: string,
  body?: unknown
) => {
  const response = await fetch(`${API}/${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
  }).catch(() => {
    throw new Error(`No demo server on ${SERVER}. Run bun run demo:up first.`);
  });
  if (response.status === 404) {
    throw new Error(`${SERVER} has no demo API. Is DEV_SANDBOX on?`);
  }
  const json = (await response.json()) as A & { readonly error?: string };
  if (!response.ok) {
    throw new Error(json.error ?? `HTTP ${response.status}`);
  }
  return json;
};

const printState = (state: State) => {
  const latest = state.log[0];
  if (latest !== undefined) {
    console.log(
      latest.error === null
        ? `fired  ${latest.label}`
        : `failed ${latest.label}: ${latest.error}`
    );
  }
  if (state.scenario !== null) {
    console.log(
      `scenario ${state.scenario}  ${state.position}/${state.steps}${state.playing ? "  playing" : ""}`
    );
  }
};

const list = async () => {
  const { presets } = await call<{ presets: readonly Preset[] }>(
    "GET",
    "presets"
  );
  const { scenarios } = await call<{ scenarios: readonly Scenario[] }>(
    "GET",
    "scenarios"
  );
  console.log("Scenarios");
  for (const scenario of scenarios) {
    console.log(
      `  ${scenario.name.padEnd(22)} ${scenario.label} (${scenario.steps} steps)`
    );
  }
  for (const surface of new Set(presets.map((preset) => preset.surface))) {
    console.log(`\n${surface} presets`);
    for (const preset of presets.filter((each) => each.surface === surface)) {
      console.log(`  ${preset.name.padEnd(22)} ${preset.label}`);
    }
  }
};

const run = async ([command, argument]: readonly (string | undefined)[]) => {
  switch (command) {
    case undefined:
    case "--help":
    case "-h":
      return console.log(USAGE);
    case "--list":
    case "list":
      return list();
    case "next":
      return printState(await call<State>("POST", "next"));
    case "scenario":
      return printState(
        await call<State>("POST", "scenario", { name: argument })
      );
    case "story":
      await call<State>("POST", "scenario", { name: argument });
      return printState(await call<State>("POST", "play", {}));
    case "play":
      return printState(
        await call<State>(
          "POST",
          "play",
          argument === undefined ? {} : { intervalMs: Number(argument) }
        )
      );
    case "stop":
      return printState(await call<State>("POST", "stop"));
    case "state":
      return console.log(
        JSON.stringify(await call<State>("GET", "state"), null, 2)
      );
    default:
      return printState(await call<State>("POST", "fire", { preset: command }));
  }
};

run(process.argv.slice(2)).catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
