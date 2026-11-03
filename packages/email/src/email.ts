import { Context, Effect, Layer, Option, Redacted } from "effect";
import { Resend } from "resend";
import { EmailConfig } from "./config";

export interface MagicLinkEmail {
  readonly email: string;
  readonly url: string;
}

export interface InvitationEmail {
  readonly email: string;
  readonly inviterName: string;
  readonly organizationName: string;
  readonly url: string;
}

export interface EmailShape {
  readonly sendInvitation: (
    input: InvitationEmail
  ) => Effect.Effect<void, unknown>;
  readonly sendMagicLink: (
    input: MagicLinkEmail
  ) => Effect.Effect<void, unknown>;
}

export class Email extends Context.Tag("@avazal/email/Email")<
  Email,
  EmailShape
>() {}

interface Message {
  readonly html: string;
  readonly kind: string;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const magicLinkMessage = (
  appName: string,
  { email, url }: MagicLinkEmail
): Message => ({
  kind: "magic link",
  to: email,
  subject: `Sign in to ${appName}`,
  text: `Sign in to ${appName}\n\nOpen this link to continue:\n${url}\n\nIf you did not request this, you can ignore this email.`,
  html: `
  <p>Open this link to sign in to ${escapeHtml(appName)}:</p>
  <p><a href="${escapeHtml(url)}">Sign in to ${escapeHtml(appName)}</a></p>
  <p>If you did not request this, you can ignore this email.</p>
`,
});

const invitationMessage = (
  appName: string,
  { email, inviterName, organizationName, url }: InvitationEmail
): Message => ({
  kind: "invitation",
  to: email,
  subject: `${inviterName} invited you to ${organizationName} on ${appName}`,
  text: `${inviterName} invited you to join ${organizationName} on ${appName}.\n\nAccept the invitation:\n${url}\n\nIf you weren't expecting this, you can ignore this email.`,
  html: `
  <p>${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(organizationName)}</strong> on ${escapeHtml(appName)}.</p>
  <p><a href="${escapeHtml(url)}">Accept the invitation</a></p>
  <p>If you weren't expecting this, you can ignore this email.</p>
`,
});

export const EmailLive = Layer.effect(
  Email,
  Effect.gen(function* () {
    const config = yield* EmailConfig;
    const resend = Option.map(
      config.apiKey,
      (apiKey) => new Resend(Redacted.value(apiKey))
    ).pipe(Option.getOrUndefined);

    const send = ({ kind, ...message }: Message) =>
      resend
        ? Effect.tryPromise({
            catch: (cause) => cause,
            try: () => resend.emails.send({ from: config.from, ...message }),
          }).pipe(
            Effect.flatMap(({ error }) =>
              error === null ? Effect.void : Effect.fail(error)
            ),
            Effect.timeout("10 seconds"),
            Effect.asVoid,
            Effect.tapError((cause) =>
              Effect.logError(`Failed to send ${kind} email`, {
                cause,
                email: message.to,
              })
            )
          )
        : Effect.logWarning("RESEND_API_KEY is not configured", {
            kind,
            email: message.to,
          });

    return {
      sendMagicLink: (input) =>
        send(magicLinkMessage(config.appName, input)).pipe(
          Effect.withSpan("Email.sendMagicLink")
        ),
      sendInvitation: (input) =>
        send(invitationMessage(config.appName, input)).pipe(
          Effect.withSpan("Email.sendInvitation")
        ),
    };
  })
);
