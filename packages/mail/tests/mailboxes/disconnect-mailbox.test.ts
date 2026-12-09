import { describe, expect } from "bun:test";
import {
  MailAccountId,
  type MailAccountStatus,
} from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import {
  MailAccounts,
  type MailAccountsShape,
} from "../../src/repositories/accounts/mail-accounts";
import {
  DisconnectMailbox,
  DisconnectMailboxLive,
  type MailboxRelease,
  MailboxReleases,
} from "../../src/services/mailboxes/disconnect-mailbox";
import { releasingProvider } from "../outbox/release-fakes";

const ACCOUNT = MailAccountId.make("macc_disconnect");
const LIVE: MailAccountStatus = { _tag: "Live" };

const unused = () => Effect.die("not used by DisconnectMailbox");

const recordingAccounts = (
  record: (step: string) => void,
  status: MailAccountStatus | undefined
): MailAccountsShape => ({
  applySignal: (_, signal) =>
    Effect.sync(() => {
      record(`local:${signal._tag}`);
      return { _tag: "Disconnected" };
    }),
  beginDisconnect: () =>
    Effect.sync(() => {
      if (status === undefined || status._tag === "Disconnected") {
        return false;
      }
      record("local:beginDisconnect");
      return true;
    }),
  clearTokenFailures: unused,
  create: unused,
  findByAuthAccount: unused,
  pendingPermission: unused,
  recordGrant: unused,
  recordTokenFailure: unused,
  remove: unused,
  requestPermission: unused,
  sendingMailboxes: unused,
  status: () => Effect.succeed(status),
  tokenSubject: unused,
});

const release =
  (record: (step: string) => void) =>
  (
    name: string,
    outcome: Effect.Effect<void, Transient> = Effect.void
  ): MailboxRelease => ({
    name,
    release: (accountId) =>
      Effect.suspend(() => {
        record(`${name}:${accountId}`);
        return outcome;
      }),
  });

const disconnectWith = ({
  failing = new Set<string>(),
  releases,
  status = LIVE,
}: {
  readonly failing?: ReadonlySet<string>;
  readonly releases: (record: (step: string) => void) => MailboxRelease[];
  readonly status?: MailAccountStatus | undefined;
}) =>
  Effect.gen(function* () {
    const steps: string[] = [];
    const record = (step: string) => {
      steps.push(step);
    };
    const harness = DisconnectMailboxLive.pipe(
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(MailAccounts, recordingAccounts(record, status)),
          Layer.succeed(MailboxReleases, releases(record)),
          releasingProvider(record, failing)
        )
      )
    );
    yield* Effect.flatMap(DisconnectMailbox, (mailbox) =>
      mailbox.disconnect(ACCOUNT)
    ).pipe(Effect.provide(harness));
    return steps;
  });

describe("DisconnectMailbox", () => {
  it.effect("closes receipt authorization before remote release starts", () =>
    Effect.gen(function* () {
      const steps = yield* disconnectWith({
        releases: (record) => [
          release(record)("calendar-channels"),
          release(record)("calendar-holds"),
        ],
      });
      expect(steps).toEqual([
        "local:beginDisconnect",
        "mail-watch",
        `calendar-channels:${ACCOUNT}`,
        `calendar-holds:${ACCOUNT}`,
        "provider-grant",
        "local:Disconnect",
      ]);
    })
  );

  it.effect("keeps going past every failed remote step", () =>
    Effect.gen(function* () {
      const steps = yield* disconnectWith({
        failing: new Set(["mail-watch", "provider-grant"]),
        releases: (record) => [
          release(record)(
            "calendar-channels",
            Effect.fail(new Transient({ reason: "calendar down" }))
          ),
          release(record)("calendar-holds", Effect.die("hold store broke")),
        ],
      });
      expect(steps).toEqual([
        "local:beginDisconnect",
        "mail-watch",
        `calendar-channels:${ACCOUNT}`,
        `calendar-holds:${ACCOUNT}`,
        "provider-grant",
        "local:Disconnect",
      ]);
    })
  );

  it.effect("leaves an already disconnected mailbox alone", () =>
    Effect.gen(function* () {
      const steps = yield* disconnectWith({
        status: { _tag: "Disconnected" },
        releases: (record) => [release(record)("calendar-holds")],
      });
      expect(steps).toEqual([]);
    })
  );
});
