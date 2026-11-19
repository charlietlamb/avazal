import { Transient } from "@avazal/schema/providers/errors";
import { Effect, Layer } from "effect";
import {
  MailProvider,
  type ProviderMailbox,
} from "../../src/ports/mail-provider";

const unused = () => Effect.die("not used by mailbox releases");

const releasingMailbox = (
  record: (step: string) => void,
  failing: ReadonlySet<string>
): ProviderMailbox => {
  const step = (name: string) => () =>
    Effect.suspend(() => {
      record(name);
      return failing.has(name)
        ? Effect.fail(new Transient({ reason: `${name} failed` }))
        : Effect.void;
    });
  return {
    ensureWatch: unused,
    fetchAttachment: unused,
    fetchAttachments: unused,
    fetchBodies: unused,
    fetchMessages: unused,
    findByMessageId: unused,
    inboxUnreadThreads: unused,
    listPage: unused,
    modify: unused,
    profile: unused,
    pullChanges: unused,
    revokeAccess: step("provider-grant"),
    send: unused,
    sendAs: unused,
    stopWatch: step("mail-watch"),
  };
};

export const releasingProvider = (
  record: (step: string) => void,
  failing: ReadonlySet<string> = new Set()
) =>
  Layer.succeed(
    MailProvider,
    MailProvider.of({ mailbox: () => releasingMailbox(record, failing) })
  );
