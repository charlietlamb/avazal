import { fileURLToPath } from "node:url";
import { Effect, Layer, Redacted } from "effect";
import { type CanvasSnapshot, verifiesCanvas } from "../src/canvas-contract";
import { canvasWriteIssue, slackEditMarkdown } from "../src/canvas-profile";
import { SlackCanvasSource, SlackCanvasSourceLive } from "../src/canvas-source";
import { SandboxConfig, SandboxWire } from "./sandbox";
import { assertSandboxTeam, SANDBOX_TEAM } from "./sandbox-team";

const PARITY = "C0CBU6N0XKK";
const RUN = `avz-test-${Date.now().toString(36)}`;
const DATE = 1_792_922_400;
const PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const CAPTURE = process.argv.includes("--capture");
const CAPTURE_PATH = fileURLToPath(
  new URL("../tests/fixtures/canvas-live.json", import.meta.url)
);

type Json = Record<string, unknown>;

const token = process.env.SLACK_LIVE_TOKEN ?? "";
if (token === "") {
  throw new Error("SLACK_LIVE_TOKEN is required");
}

const send = async (
  method: string,
  params: Json,
  form: boolean
): Promise<Json> => {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": form
        ? "application/x-www-form-urlencoded"
        : "application/json; charset=utf-8",
    },
    body: form
      ? new URLSearchParams(
          Object.entries(params).map(([key, value]) => [
            key,
            typeof value === "string" ? value : JSON.stringify(value),
          ])
        )
      : JSON.stringify(params),
  });
  if (response.status === 429) {
    const wait = Number(response.headers.get("retry-after") ?? "5");
    await Bun.sleep(wait * 1000);
    return send(method, params, form);
  }
  const body: Json = await response.json();
  if (body.ok !== true) {
    throw new Error(`${method} failed: ${String(body.error)}`);
  }
  return body;
};

const slack = (method: string, params: Json) => send(method, params, false);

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

const LAYOUT =
  "::: {.layout}\n::: {.column}\nLeft\n:::\n::: {.column}\nRight\n:::\n:::";

const fileElements = (image: string | undefined) =>
  image === undefined
    ? []
    : ([
        ["file-image", `![tiny.png](${image})`],
        ["file-image-inline", `See ![tiny.png](${image}) here`],
        [
          "file-image-column",
          `::: {.layout}\n::: {.column}\n![tiny.png](${image})\n:::\n:::`,
        ],
      ] as const);

const seedMarkdown = (user: string) =>
  [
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

const elements = (
  user: string,
  group: string | undefined,
  image: string | undefined
) =>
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
    ["callout-tight-before", "Intro\n::: {.callout}\nMiddle\n:::\n\nOutro"],
    ["callout-tight-after", "Intro\n\n::: {.callout}\nMiddle\n:::\nOutro"],
    ["date-embed", "Due ![](slack_date:2026-10-26)"],
    ["date-embed-alone", "![](slack_date:2026-10-26)"],
    ["layout", LAYOUT],
    [
      "layout-padded",
      "::: {.layout}\n\n::: {.column}\n\nLeft\n\n:::\n\n::: {.column}\n\nRight\n\n:::\n\n:::",
    ],
    ["layout-one-column", "::: {.layout}\n::: {.column}\nOnly\n:::\n:::"],
    ["layout-between", `Intro\n\n${LAYOUT}\n\nOutro`],
    ["layout-tight", `Intro\n${LAYOUT}\nOutro`],
    [
      "layout-rich",
      "::: {.layout}\n::: {.column}\n## Left\n\n- one\n- two\n:::\n::: {.column}\nRight <@" +
        user +
        ">\n:::\n:::",
    ],
    ...fileElements(image),
    ["user-card", `![](https://avazal.slack.com/team/${user})`],
    ["quote-hard-break", "> one\\\n> two"],
    ["list-soft-break", "* one\n  more\n* two"],
    ["list-hard-break", "* one\\\n  more\n* two"],
    ["ordered-nested", "1. a\n   1. b\n2. c"],
    ["checklist-nested", "- [ ] a\n  - [x] b"],
    ["entities", "a &lt; b &amp; c &copy; d"],
    ["escape-safe", "1 \\* 2 and \\[x\\]"],
    ["autolink-email", "<team@avazal.com>"],
    ["image", "![logo](https://a.slack-edge.com/80588/img/slack_logo_240.png)"],
    ["unfurl", `![](https://avazal.slack.com/archives/${PARITY})`],
    ["html", "<b>bold</b>"],
    ["comparison", "a < b and c > d"],
    ["escapes", "1 \\* 2, snake_case, \\_x\\_, [brackets]"],
    ["blank-lines", "One\n\n\n\nTwo"],
    ["trailing-newline", "Text\n"],
    ["source-seed", seedMarkdown(user)],
  ] as const;

interface Result {
  readonly error?: string;
  readonly output?: string;
}

interface Probe extends Result {
  readonly input: string;
  readonly name: string;
  readonly payload?: string;
  readonly payloadResult?: Result;
}

const roundTrip = async (
  canvas: string,
  title: string,
  markdown: string
): Promise<Result> => {
  try {
    await replaceAll(canvas, markdown);
    const content = await exported(canvas);
    const heading = `# ${title}\n\n`;
    return {
      output: content.startsWith(heading)
        ? content.slice(heading.length)
        : content,
    };
  } catch (error) {
    return { error: String(error) };
  }
};

const probe = async (
  canvas: string,
  title: string,
  name: string,
  input: string
): Promise<Probe> => {
  const raw = await roundTrip(canvas, title, input);
  const payload = slackEditMarkdown(input);
  return payload === input
    ? { name, input, ...raw }
    : {
        name,
        input,
        ...raw,
        payload,
        payloadResult: await roundTrip(canvas, title, payload),
      };
};

const uploadImage = async () => {
  try {
    const bytes = Buffer.from(PIXEL, "base64");
    const ticket = await send(
      "files.getUploadURLExternal",
      { filename: "tiny.png", length: String(bytes.length) },
      true
    );
    const upload = await fetch(field(ticket, "upload_url"), {
      method: "POST",
      body: bytes,
    });
    if (!upload.ok) {
      throw new Error(`upload failed: ${upload.status}`);
    }
    const id = field(ticket, "file_id");
    await send(
      "files.completeUploadExternal",
      { files: [{ id, title: "tiny.png" }] },
      true
    );
    const info = await send("files.info", { file: id }, true);
    const file = info.file as Json;
    return { id, permalink: field(file, "permalink") };
  } catch (error) {
    console.log(JSON.stringify({ imageSkipped: String(error) }));
    return;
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

    yield* Effect.promise(() => replaceAll(canvas, seedMarkdown(user)));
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

const cleanResult = (result: Result, clean: (value: string) => string) => ({
  ...(result.output === undefined ? {} : { output: clean(result.output) }),
  ...(result.error === undefined ? {} : { error: clean(result.error) }),
});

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
        ...cleanResult(entry, clean),
        ...(entry.payload === undefined
          ? {}
          : {
              payload: clean(entry.payload),
              payloadResult: cleanResult(entry.payloadResult ?? {}, clean),
            }),
      })),
      null,
      2
    )}\n`
  );
  console.log(JSON.stringify({ captured: CAPTURE_PATH }));
};

const unsafeAccepts = (probes: readonly Probe[]) =>
  probes
    .filter(
      (entry) =>
        canvasWriteIssue(entry.input, { richWrites: true }) === undefined
    )
    .filter((entry) => {
      const sent = entry.payloadResult ?? entry;
      return (
        sent.output === undefined ||
        !verifiesCanvas(
          { title: "Plan", markdown: sent.output },
          { title: "Plan", markdown: entry.input }
        )
      );
    })
    .map((entry) => entry.name);

const diagnose = async (
  canvas: string,
  error: unknown,
  clean: (value: string) => string
) => {
  const info = await send("files.info", { file: canvas }, true);
  const file = info.file as Json;
  const content = await exported(canvas);
  console.log(
    JSON.stringify({
      failure: clean(String(error)).slice(0, 300),
      title: clean(field(file, "title")),
      exportHead: clean(content.slice(0, 200)),
    })
  );
};

const main = async () => {
  const who = await slack("auth.test", {});
  assertSandboxTeam(field(who, "team_id"));
  const user = field(who, "user_id");
  const group = await usergroup();
  const image = await uploadImage();
  const title = `${RUN} canvas`;
  const created = await createScratch(title);
  const canvas = field(created, "canvas_id");
  console.log(JSON.stringify({ run: RUN, canvas, image: image?.id }));
  const clean = sanitizer({
    [user]: "U0123ABC",
    [PARITY]: "C024BE91L",
    [group ?? ""]: "S0614TZR7",
    [SANDBOX_TEAM]: "T0123ABC",
    [canvas]: "F0123CANVAS",
    [image?.id ?? ""]: "F0456IMAGE",
    "avazal.slack.com": "example.slack.com",
  });
  try {
    const probes: Probe[] = [];
    for (const [name, input] of elements(user, group, image?.permalink)) {
      const result = await probe(canvas, title, name, input);
      probes.push(result);
      console.log(JSON.stringify(result));
    }
    if (CAPTURE) {
      await capture(probes, clean);
    }
    const unsafe = unsafeAccepts(probes);
    console.log(
      JSON.stringify({ check: "accepted probes round-trip", unsafe })
    );
    const sourceResults = await Effect.runPromise(
      sourceChecks(canvas, title, user)
    ).catch(async (error: unknown) => {
      await diagnose(canvas, error, clean);
      return [{ check: "source checks completed", ok: false }];
    });
    const checks = [
      { check: "accepted probes round-trip", ok: unsafe.length === 0 },
      ...sourceResults,
    ];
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
    if (image !== undefined) {
      await send("files.delete", { file: image.id }, true);
      console.log(JSON.stringify({ deletedImage: image.id }));
    }
  }
};

await main();
