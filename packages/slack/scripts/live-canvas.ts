import { fileURLToPath } from "node:url";
import { Effect, Layer, Redacted } from "effect";
import type { CanvasSnapshot } from "../src/canvas-contract";
import { SlackCanvasSource, SlackCanvasSourceLive } from "../src/canvas-source";
import { SandboxConfig, SandboxWire } from "./sandbox";
import { assertSandboxTeam, SANDBOX_TEAM } from "./sandbox-team";

const PARITY = "C0CBU6N0XKK";
const RUN = `avz-test-${Date.now().toString(36)}`;
const DATE = 1_792_922_400;
const CAPTURE = process.argv.includes("--capture");
const CAPTURE_PATH = fileURLToPath(
  new URL("../tests/fixtures/canvas-live.json", import.meta.url)
);

type Json = Record<string, unknown>;

const token = process.env.SLACK_LIVE_TOKEN ?? "";
if (token === "") {
  throw new Error("SLACK_LIVE_TOKEN is required");
}

const slack = async (method: string, params: Json): Promise<Json> => {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(params),
  });
  const body: Json = await response.json();
  if (body.ok !== true) {
    throw new Error(`${method} failed: ${String(body.error)}`);
  }
  return body;
};

const field = (body: Json, key: string) => {
  const value = body[key];
  return typeof value === "string" ? value : "";
};

const markdownContent = (markdown: string) => ({
  type: "markdown",
  markdown,
});

const replaceAll = (canvas: string, markdown: string) =>
  slack("canvases.edit", {
    canvas_id: canvas,
    changes: [
      { operation: "replace", document_content: markdownContent(markdown) },
    ],
  });

const exported = async (canvas: string) =>
  field(
    await slack("canvases.getContent", {
      canvas_id: canvas,
      content_type: "markdown",
    }),
    "content"
  );

const elements = (user: string, group: string | undefined) =>
  [
    ["h1", "# Heading one"],
    ["h2", "## Heading two"],
    ["h3", "### Heading three"],
    ["h4", "#### Heading four"],
    ["paragraph", "Plain paragraph"],
    ["two-paragraphs", "First\n\nSecond"],
    ["soft-break", "Line one\nLine two"],
    ["hard-break-spaces", "Line one  \nLine two"],
    ["hard-break-backslash", "Line one\\\nLine two"],
    ["br", "Line one<br>Line two"],
    ["bold-stars", "**bold**"],
    ["bold-underscores", "__bold__"],
    ["italic-star", "*italic*"],
    ["italic-underscore", "_italic_"],
    ["strike", "~~struck~~"],
    ["code-span", "`code` span"],
    ["mixed-inline", "**bold _nested italic_** and ~~gone~~ `x`"],
    ["bullets-dash", "- one\n- two"],
    ["bullets-star", "* one\n* two"],
    ["bullets-nested", "- one\n  - nested\n- two"],
    ["ordered", "1. first\n2. second"],
    ["ordered-start", "3. third\n4. fourth"],
    ["checklist", "- [ ] todo\n- [x] done"],
    ["table", "| A | B |\n| --- | --- |\n| 1 | 2 |"],
    ["table-tight", "|A|B|\n|--|--|\n|1|2|"],
    ["code-fence", "```\nconst a = 1;\n```"],
    ["code-fence-lang", "```ts\nconst a = 1;\n```"],
    ["quote", "> quoted"],
    ["quote-multi", "> one\n> two"],
    ["divider", "Before\n\n---\n\nAfter"],
    ["divider-stars", "Before\n\n***\n\nAfter"],
    ["link", "[Avazal](https://avazal.com)"],
    ["autolink", "<https://avazal.com>"],
    ["bare-url", "https://avazal.com"],
    ["emoji", "Ship it :tada:"],
    ["emoji-unicode", "Ship it 🎉 café 東京"],
    ["user-image", `![](@${user})`],
    ["user-inline-image", `Owner ![](@${user}) today`],
    ["user-token", `Owner <@${user}> today`],
    ["user-token-label", `Owner <@${user}|someone> today`],
    ["channel-image", `See ![](#${PARITY}) now`],
    ["channel-token", `See <#${PARITY}> now`],
    ["channel-token-label", `See <#${PARITY}|parity> now`],
    ["here", "<!here> standup"],
    ["channel-broadcast", "Heads up <!channel>"],
    ["everyone", "Heads up <!everyone>"],
    ...(group === undefined
      ? []
      : [
          ["subteam", `Ask <!subteam^${group}>`],
          ["subteam-label", `Ask <!subteam^${group}|@group>`],
        ]),
    ["date", `Due <!date^${DATE}^{date_short}|26 Oct>`],
    ["date-link", `Due <!date^${DATE}^{date_short}^https://avazal.com|26 Oct>`],
    ["callout", "::: {.callout}\nCallout body\n:::"],
    ["callout-padded", "::: {.callout}\n\nCallout body\n\n:::"],
    ["callout-list", "::: {.callout}\n- one\n- two\n:::"],
    [
      "callout-tokens",
      `::: {.callout}\nOwner <@${user}> on <!date^${DATE}^{date_short}|26 Oct>\n:::`,
    ],
    ["callout-between", "Intro\n\n::: {.callout}\nMiddle\n:::\n\nOutro"],
    ["callout-tight", "Intro\n::: {.callout}\nMiddle\n:::\nOutro"],
    ["image", "![logo](https://a.slack-edge.com/80588/img/slack_logo_240.png)"],
    ["unfurl", `![](https://avazal.slack.com/archives/${PARITY})`],
    ["html", "<b>bold</b>"],
    ["comparison", "a < b and c > d"],
    ["escapes", "1 \\* 2, snake_case, \\_x\\_, [brackets]"],
    ["blank-lines", "One\n\n\n\nTwo"],
    ["trailing-newline", "Text\n"],
  ] as const;

interface Probe {
  readonly error?: string;
  readonly input: string;
  readonly name: string;
  readonly output?: string;
}

const probe = async (
  canvas: string,
  title: string,
  name: string,
  input: string
): Promise<Probe> => {
  try {
    await replaceAll(canvas, input);
    const content = await exported(canvas);
    const heading = `# ${title}\n\n`;
    return {
      name,
      input,
      output: content.startsWith(heading)
        ? content.slice(heading.length)
        : content,
    };
  } catch (error) {
    return { name, input, error: String(error) };
  }
};

const usergroup = async () => {
  try {
    const body = await slack("usergroups.list", {});
    const groups = body.usergroups;
    const first = Array.isArray(groups) ? groups[0] : undefined;
    return typeof first === "object" && first !== null && "id" in first
      ? String(first.id)
      : undefined;
  } catch {
    return;
  }
};

const sourceChecks = (canvas: string, title: string, user: string) =>
  Effect.gen(function* () {
    const source = yield* SlackCanvasSource;
    const caller = { token: Redacted.make(token), teamId: SANDBOX_TEAM };
    const results: { readonly check: string; readonly ok: boolean }[] = [];
    const record = (check: string, ok: boolean) =>
      Effect.sync(() => {
        results.push({ check, ok });
        console.log(JSON.stringify({ check, ok }));
      });
    const write = (base: CanvasSnapshot, local: CanvasSnapshot) =>
      Effect.gen(function* () {
        const plan = yield* source.plan(caller, canvas, {
          base,
          local,
          bodyWrite: "replace-document",
        });
        if (plan._tag !== "Ready") {
          return { plan: plan._tag, matches: false };
        }
        yield* Effect.forEach(plan.steps, (step) =>
          source.applyStep(caller, canvas, step)
        );
        const verified = yield* source.verify(caller, canvas, local);
        return { plan: plan._tag, matches: verified.matches };
      });

    const seed = [
      "## Plan",
      "",
      `Owner <@${user}> due <!date^${DATE}^{date_short}|26 Oct>`,
      "",
      "::: {.callout}",
      "Inside the callout",
      ":::",
      "",
      "- [ ] todo",
      "- [x] done",
    ].join("\n");
    yield* Effect.promise(() => replaceAll(canvas, seed));
    const base = yield* source.read(caller, canvas);
    yield* record("read seed", base.title === title);
    console.log(JSON.stringify({ seedExport: base.markdown }));

    const insideCallout = {
      ...base,
      markdown: base.markdown.replace("Inside the callout", "Edited callout"),
    };
    const edited = yield* write(base, insideCallout);
    yield* record(
      `edit inside callout (${edited.plan})`,
      edited.plan === "Ready" && edited.matches
    );
    const afterEdit = yield* source.read(caller, canvas);

    const nextToToken = {
      ...afterEdit,
      markdown: afterEdit.markdown.replace("Owner ", "Lead "),
    };
    const tokenEdit = yield* write(afterEdit, nextToToken);
    yield* record(
      `edit next to tokens (${tokenEdit.plan})`,
      tokenEdit.plan === "Ready" && tokenEdit.matches
    );
    const afterToken = yield* source.read(caller, canvas);

    const appended = {
      ...afterToken,
      markdown: `${afterToken.markdown}\n\nAppended paragraph`,
    };
    const appendPlan = yield* source.plan(caller, canvas, {
      base: afterToken,
      local: appended,
    });
    if (appendPlan._tag === "Ready") {
      yield* Effect.forEach(appendPlan.steps, (step) =>
        source.applyStep(caller, canvas, step)
      );
    }
    yield* record(
      `append (${appendPlan._tag})`,
      appendPlan._tag === "Ready" &&
        (yield* source.verify(caller, canvas, appended)).matches
    );
    const afterAppend = yield* source.read(caller, canvas);

    const renamed = { ...afterAppend, title: `${title} renamed` };
    const renamePlan = yield* source.plan(caller, canvas, {
      base: afterAppend,
      local: renamed,
    });
    if (renamePlan._tag === "Ready") {
      yield* Effect.forEach(renamePlan.steps, (step) =>
        source.applyStep(caller, canvas, step)
      );
    }
    yield* record(
      `rename (${renamePlan._tag})`,
      renamePlan._tag === "Ready" &&
        (yield* source.verify(caller, canvas, renamed)).matches
    );
    const afterRename = yield* source.read(caller, canvas);

    yield* Effect.promise(() =>
      slack("canvases.edit", {
        canvas_id: canvas,
        changes: [
          {
            operation: "insert_at_end",
            document_content: markdownContent("Concurrent edit"),
          },
        ],
      })
    );
    const conflict = yield* source.plan(caller, canvas, {
      base: afterRename,
      local: { ...afterRename, markdown: `${afterRename.markdown}\n\nOurs` },
    });
    yield* record(`conflict (${conflict._tag})`, conflict._tag === "Conflict");
    return results;
  }).pipe(
    Effect.provide(
      SlackCanvasSourceLive.pipe(
        Layer.provide(Layer.merge(SandboxWire, SandboxConfig))
      )
    )
  );

const createScratch = async (title: string) => {
  const content = markdownContent("Scratch");
  try {
    return await slack("canvases.create", { title, document_content: content });
  } catch (error) {
    console.log(
      JSON.stringify({ standalone: String(error), fallback: "channel" })
    );
    return slack("canvases.create", {
      title,
      document_content: content,
      channel_id: PARITY,
    });
  }
};

const sanitizer = (ids: Readonly<Record<string, string>>) => {
  const pairs = Object.entries(ids).filter(([real]) => real !== "");
  return (value: string) =>
    pairs.reduce((text, [real, safe]) => text.replaceAll(real, safe), value);
};

const capture = async (
  probes: readonly Probe[],
  clean: (value: string) => string
) => {
  await Bun.write(
    CAPTURE_PATH,
    `${JSON.stringify(
      probes.map((entry) => ({
        name: entry.name,
        input: clean(entry.input),
        ...(entry.output === undefined ? {} : { output: clean(entry.output) }),
        ...(entry.error === undefined ? {} : { error: clean(entry.error) }),
      })),
      null,
      2
    )}\n`
  );
  console.log(JSON.stringify({ captured: CAPTURE_PATH }));
};

const main = async () => {
  const who = await slack("auth.test", {});
  assertSandboxTeam(field(who, "team_id"));
  const user = field(who, "user_id");
  const group = await usergroup();
  const title = `${RUN} canvas`;
  const created = await createScratch(title);
  const canvas = field(created, "canvas_id");
  console.log(JSON.stringify({ run: RUN, canvas }));
  try {
    const probes: Probe[] = [];
    for (const [name, input] of elements(user, group)) {
      const result = await probe(canvas, title, name, input);
      probes.push(result);
      console.log(JSON.stringify(result));
    }
    if (CAPTURE) {
      await capture(
        probes,
        sanitizer({
          [user]: "U0123ABC",
          [PARITY]: "C024BE91L",
          [group ?? ""]: "S0614TZR7",
          [SANDBOX_TEAM]: "T0123ABC",
          [canvas]: "F0123CANVAS",
          "avazal.slack.com": "example.slack.com",
        })
      );
    }
    const checks = await Effect.runPromise(sourceChecks(canvas, title, user));
    console.log(
      JSON.stringify({
        probes: probes.length,
        exact: probes.filter((p) => p.output === p.input).length,
        changed: probes.filter(
          (p) => p.output !== undefined && p.output !== p.input
        ).length,
        refused: probes.filter((p) => p.error !== undefined).length,
        checks: checks.length,
        passed: checks.filter((check) => check.ok).length,
      })
    );
    if (checks.some((check) => !check.ok)) {
      process.exitCode = 1;
    }
  } finally {
    await slack("canvases.delete", { canvas_id: canvas });
    console.log(JSON.stringify({ deleted: canvas }));
  }
};

await main();
