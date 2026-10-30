import { Schema } from "effect";

export const SignInFlow = Schema.Literal("signIn", "addAccount");
export type SignInFlow = typeof SignInFlow.Type;

export const LinkRequest = Schema.Struct({
  providerId: Schema.optional(Schema.String),
  scopes: Schema.optional(Schema.Array(Schema.String)),
  callbackPath: Schema.String,
  errorPath: Schema.String,
});
export type LinkRequest = typeof LinkRequest.Type;

export const MenuCommand = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  group: Schema.String,
  accelerator: Schema.optional(Schema.String),
  hint: Schema.optional(Schema.String),
});
export type MenuCommand = typeof MenuCommand.Type;

export const MailNotification = Schema.Struct({
  title: Schema.String,
  body: Schema.String,
  path: Schema.String,
});
export type MailNotification = typeof MailNotification.Type;

export const UpdateState = Schema.Union(
  Schema.Struct({ status: Schema.Literal("idle") }),
  Schema.Struct({
    status: Schema.Literal("downloading"),
    version: Schema.String,
    percent: Schema.Number,
  }),
  Schema.Struct({ status: Schema.Literal("ready"), version: Schema.String })
);
export type UpdateState = typeof UpdateState.Type;

export const DesktopInvoke = {
  cancelRead: Schema.String,
  openSlack: Schema.String,
  connectSlackSession: Schema.Null,
  syncSlackThreads: Schema.Null,
  signIn: SignInFlow,
  link: LinkRequest,
  setMenu: Schema.Array(MenuCommand),
  setBadge: Schema.Number,
  notify: MailNotification,
  requestUpdate: Schema.Null,
  installUpdate: Schema.Null,
} as const;
export type DesktopInvoke = {
  readonly [K in keyof typeof DesktopInvoke]: (typeof DesktopInvoke)[K]["Type"];
};

export const DesktopEvent = {
  slackLink: Schema.String,
  command: Schema.String,
  navigate: Schema.String,
  signInFailed: Schema.String,
  update: UpdateState,
} as const;
export type DesktopEvent = {
  readonly [K in keyof typeof DesktopEvent]: (typeof DesktopEvent)[K]["Type"];
};
