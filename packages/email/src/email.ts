import { escapeHtml } from "@avazal/schema/mail/content/html-escape";
import { Context, Effect, Layer, Option, Redacted, Schema } from "effect";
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

export class EmailSendFailed extends Schema.TaggedError<EmailSendFailed>()(
  "EmailSendFailed",
  { kind: Schema.String, reason: Schema.String }
) {}

export interface EmailShape {
  readonly sendAccountDeletionScheduled: (input: {
    readonly email: string;
    readonly deletionDate: string;
    readonly url: string;
  }) => Effect.Effect<void, EmailSendFailed>;
  readonly sendInvitation: (
    input: InvitationEmail
  ) => Effect.Effect<void, EmailSendFailed>;
  readonly sendMagicLink: (
    input: MagicLinkEmail
  ) => Effect.Effect<void, EmailSendFailed>;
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

const errorName = (error: unknown) =>
  error instanceof Error ? error.name : typeof error;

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
            catch: (cause) =>
              new EmailSendFailed({ kind, reason: errorName(cause) }),
            try: () => resend.emails.send({ from: config.from, ...message }),
          }).pipe(
            Effect.flatMap(({ error }) =>
              error === null
                ? Effect.void
                : Effect.fail(new EmailSendFailed({ kind, reason: error.name }))
            ),
            Effect.timeoutFail({
              duration: "10 seconds",
              onTimeout: () => new EmailSendFailed({ kind, reason: "timeout" }),
            }),
            Effect.tapError((error) =>
              Effect.logError("email send failed").pipe(
                Effect.annotateLogs({
                  kind,
                  email: message.to,
                  failure: error.reason,
                })
              )
            )
          )
        : Effect.logWarning("RESEND_API_KEY is not configured").pipe(
            Effect.annotateLogs({ kind, email: message.to })
          );

    return {
      sendAccountDeletionScheduled: ({ email, deletionDate, url }) =>
        send({
          kind: "account deletion",
          to: email,
          subject: `Your ${config.appName} account is scheduled for deletion`,
          text: `Your account will be deleted on ${deletionDate}. Cancel from your profile settings: ${url}`,
          html: `<p>Your account will be deleted on ${escapeHtml(deletionDate)}.</p><p><a href="${escapeHtml(url)}">Cancel in profile settings</a></p>`,
        }).pipe(Effect.withSpan("Email.sendAccountDeletionScheduled")),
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
