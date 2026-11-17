import { afterEach, expect, spyOn, test } from "bun:test";
import { Effect, Layer, Logger, Option, Redacted } from "effect";
import { EmailConfig } from "../src/config";
import { Email, EmailLive } from "../src/email";

const RECIPIENT = "canary-recipient@example.com";

const ConfigWithKey = Layer.succeed(EmailConfig, {
  apiKey: Option.some(Redacted.make("re_test")),
  appName: "Avazal",
  from: "Avazal <onboarding@resend.dev>",
});

const ConfigWithoutKey = Layer.succeed(EmailConfig, {
  apiKey: Option.none(),
  appName: "Avazal",
  from: "Avazal <onboarding@resend.dev>",
});

interface Sent {
  readonly html: string;
  readonly subject: string;
}

const respondWith = (response: () => Response) => {
  const sent: Sent[] = [];
  spyOn(globalThis, "fetch").mockImplementation(((
    _url: unknown,
    init?: RequestInit
  ) => {
    sent.push(JSON.parse(String(init?.body)) as Sent);
    return Promise.resolve(response());
  }) as unknown as typeof fetch);
  return sent;
};

const accepted = () => Response.json({ id: "email_1" });

test("account deletion email includes the scheduled date and cancellation settings link", async () => {
  const sent = respondWith(accepted);
  await Effect.runPromise(
    Effect.flatMap(Email, (email) =>
      email.sendAccountDeletionScheduled({
        email: RECIPIENT,
        deletionDate: "2026-01-08T00:00:00Z",
        url: "https://avazal.test/settings/profile",
      })
    ).pipe(Effect.provide(EmailLive), Effect.provide(ConfigWithKey))
  );
  expect(sent[0]?.subject).toContain("scheduled for deletion");
  expect(sent[0]?.html).toContain("2026-01-08T00:00:00Z");
  expect(sent[0]?.html).toContain("https://avazal.test/settings/profile");
});

const sendInvitation = (inviterName: string, organizationName: string) =>
  Effect.flatMap(Email, (email) =>
    email.sendInvitation({
      email: RECIPIENT,
      inviterName,
      organizationName,
      url: "https://avazal.test/accept-invite/inv_1",
    })
  );

const capturingLogs = <A, E>(
  effect: Effect.Effect<A, E, Email>,
  config = ConfigWithKey
) => {
  const lines: string[] = [];
  const capture = Logger.map(Logger.logfmtLogger, (line) => {
    lines.push(line);
  });
  return Effect.runPromise(
    effect.pipe(
      Effect.either,
      Effect.provide(EmailLive),
      Effect.provide(config),
      Effect.provide(Logger.replace(Logger.defaultLogger, capture)),
      Effect.map((result) => ({ result, logged: lines.join("\n") }))
    )
  );
};

afterEach(() => {
  (globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.();
});

test("an invitation escapes the inviter and organization names in its html", async () => {
  const sent = respondWith(accepted);
  await capturingLogs(
    sendInvitation('Eve <script>"x"</script>', 'Acme & <b>"Co"</b>')
  );

  const html = sent[0]?.html ?? "";
  expect(html).toContain("Eve &lt;script&gt;&quot;x&quot;&lt;/script&gt;");
  expect(html).toContain(
    "<strong>Acme &amp; &lt;b&gt;&quot;Co&quot;&lt;/b&gt;</strong>"
  );
  expect(html).not.toContain("<script>");
  expect(sent[0]?.subject).toBe(
    'Eve <script>"x"</script> invited you to Acme & <b>"Co"</b> on Avazal'
  );
});

test("a rejected send fails with the provider error name and keeps the address out of the message", async () => {
  respondWith(() =>
    Response.json(
      {
        name: "validation_error",
        message: `Invalid to field: ${RECIPIENT}`,
        statusCode: 422,
      },
      { status: 422 }
    )
  );
  const { result, logged } = await capturingLogs(sendInvitation("Eve", "Acme"));

  expect(result._tag).toBe("Left");
  expect(result._tag === "Left" && result.left).toMatchObject({
    _tag: "EmailSendFailed",
    kind: "invitation",
    reason: "validation_error",
  });
  expect(logged).toContain('message="email send failed"');
  expect(logged).toContain("failure=validation_error");
  expect(logged).not.toContain("Invalid to field");
  expect(logged.match(new RegExp(RECIPIENT, "g"))?.length).toBe(1);
  expect(logged).toContain(`email=${RECIPIENT}`);
});

test("a missing API key logs a warning with the address as an annotation", async () => {
  const { logged } = await capturingLogs(
    Effect.flatMap(Email, (email) =>
      email.sendMagicLink({ email: RECIPIENT, url: "https://avazal.test/l" })
    ),
    ConfigWithoutKey
  );

  expect(logged).toContain('message="RESEND_API_KEY is not configured"');
  expect(logged).toContain(`email=${RECIPIENT}`);
  expect(logged).toContain('kind="magic link"');
});
