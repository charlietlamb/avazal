import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { Auth } from "@avazal/auth";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatBotGrant,
  chatMembership,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { ChatAccountId, SlackMemberId } from "@avazal/schema/chat/ids";
import { seedMember } from "@avazal/testing/fixtures";
import { symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { Clock, Effect, Option } from "effect";
import { linkSlackConnect } from "../../assistant/assistant-harness";
import { openWorkspace } from "../../worker/worker-harness";
import { connectSlack, SLACK } from "../chat-write-harness";
import { pinnedSlackDraft } from "../native-slack-inbox-harness";

export const RULES = 100;
export const NO_MATCH_CHANNEL = "C0BENCHOTHER";

export const seedWorld = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const slug = "native-slack-bench";
  yield* fake.addConversation({
    id: NO_MATCH_CHANNEL,
    name: "benchmark-unmatched",
    kind: "public_channel",
    members: [SLACK.bob, "U0NATIVESLACKBENCH"],
  });
  const linked = yield* connectSlack(slug);
  const owner = Option.getOrThrow(yield* openWorkspace(`${slug}@acme.test`));
  yield* linkSlackConnect(linked.session);
  const base = yield* pinnedSlackDraft(linked);
  const store = yield* TriggerStore;
  const db = yield* Database;
  const sync = yield* ChatSync;
  const [grant] = yield* Effect.promise(() =>
    db
      .select()
      .from(chatBotGrant)
      .where(eq(chatBotGrant.workspaceId, linked.workspaceId))
  );
  if (grant === undefined) {
    return yield* Effect.dieMessage("Missing Slack Connect grant");
  }
  yield* sync.handle({
    _tag: "ChatBotInspect",
    authAccountId: grant.authAccountId,
  });
  const auth = yield* Auth;
  const { secretConfig } = yield* Effect.promise(() => auth.$context);
  const { organizationId } = owner;
  const conversationId = linked.conversationOf(SLACK.general);
  const createdAt = new Date(yield* Clock.currentTimeMillis);

  const initial = yield* store.insert(owner, base, true);
  const others = yield* Effect.forEach(
    Array.from({ length: RULES - 1 }, (_, index) => index + 1),
    (index) =>
      Effect.gen(function* () {
        const name = `benchmark-user-${index}`;
        const remote = SlackMemberId.make(`U0BENCHUSER${index}`);
        const member = yield* seedMember(organizationId, name);
        yield* fake.addUser({
          id: remote,
          name,
          realName: name,
          email: `${name}@example.test`,
        });
        yield* fake.join({ channel: SLACK.general, user: remote });
        const token = yield* fake.grantToken(remote, [
          "channels:read",
          "channels:history",
        ]);
        const accessToken = yield* Effect.promise(() =>
          symmetricEncrypt({ key: secretConfig, data: token })
        );
        const authAccountId = `benchmark-auth-${index}`;
        const accountId = ChatAccountId.make(`chac_benchmark-${index}`);
        const { userId } = member;
        const { workspaceId } = linked;
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx.insert(account).values({
              id: authAccountId,
              accountId: remote,
              providerId: "slack",
              userId,
              accessToken,
              createdAt,
              updatedAt: createdAt,
            });
            await tx.insert(chatAccount).values({
              id: accountId,
              workspaceId,
              organizationId,
              userId,
              authAccountId,
              memberExternalId: remote,
              status: "active",
              createdAt,
              updatedAt: createdAt,
            });
            await tx
              .insert(chatMembership)
              .values({ accountId, conversationId, organizationId });
          })
        );
        const draft: typeof base = {
          ...base,
          agent: {
            _tag: "Avazal",
            slack: {
              destination: { accountId, workspaceId, memberId: remote },
              recipe: "forward",
            },
          },
        };
        return { trigger: yield* store.insert(member, draft, true), draft };
      }),
    { concurrency: 8 }
  );
  const summarize = Effect.forEach(
    [{ trigger: initial, draft: base }, ...others],
    ({ trigger, draft }) =>
      store.update(
        organizationId,
        trigger.id,
        {
          ...draft,
          agent: {
            _tag: "Avazal",
            slack: {
              destination: draft.agent.slack.destination,
              recipe: "summarize",
            },
          },
          prompt: "Summarize the current checkout incident.",
        },
        true
      ),
    { concurrency: 8, discard: true }
  );
  return { workspaceId: linked.workspaceId, organizationId, summarize };
});
