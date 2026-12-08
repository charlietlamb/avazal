import { AuthLive } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { AuthConfig, type GmailOAuthConfig } from "@avazal/auth/config";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/membership/member-lifecycle";
import { MembershipLive } from "@avazal/auth/membership/membership";
import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import { BillingOff } from "@avazal/billing/ports/billing";
import { BrandLookup } from "@avazal/brand/brand-lookup";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { EmailLive } from "@avazal/email";
import { EmailConfig } from "@avazal/email/config";
import { loopbackOrigins } from "@avazal/schema/public/loopback-origins";
import { Effect, Layer, Option, Redacted } from "effect";

export const API_ORIGIN = "http://127.0.0.1:3003";
export const WEB_ORIGIN = "http://localhost:3005";

export const authHarness = ({
  passwordSignIn,
  gmail,
}: {
  readonly passwordSignIn: boolean;
  readonly gmail?: GmailOAuthConfig;
}) =>
  MembershipLive.pipe(
    Layer.provideMerge(
      AuthLive.pipe(
        Layer.provide(EmailLive),
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(AuthConfig, {
              github: undefined,
              gmail,
              google: undefined,
              secret: Redacted.make("test-secret-at-least-32-characters-long"),
              trustedOrigins: [WEB_ORIGIN],
              url: API_ORIGIN,
              origins: loopbackOrigins(API_ORIGIN),
              passwordSignIn,
            }),
            Layer.succeed(EmailConfig, {
              apiKey: Option.none(),
              appName: "Avazal",
              from: "Avazal <test@example.com>",
            }),
            Layer.succeed(AccountHooks, {
              onLinked: () => Promise.resolve(),
              onUnlinking: () => Promise.resolve(),
              onUpdated: () => Promise.resolve(),
            }),
            BillingOff,
            Layer.succeed(OrganizationDeletion, {
              beforeDelete: () => Promise.resolve(),
            }),
            Layer.succeed(BrandLookup, {
              lookup: () => Effect.succeedNone,
            }),
            MemberLifecycleLive.pipe(
              Layer.provide(
                Layer.succeed(MemberAccounts, { deactivate: () => Effect.void })
              )
            )
          )
        )
      )
    ),
    Layer.provideMerge(TestDatabase)
  );
