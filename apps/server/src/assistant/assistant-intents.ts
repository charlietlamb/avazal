import type { DescribeStep } from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { DraftEdits } from "@avazal/ambient/services/assistant/draft-edit";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { SlackActors } from "@avazal/chat/repositories/accounts/slack-actors";
import type { AskAction } from "@avazal/schema/agents/runs/events";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { AssistantIntent, withAskRef } from "@avazal/schema/assistant/intent";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { ModalBlock } from "@avazal/schema/slack/blocks";
import type {
  BlockActions,
  Interaction,
  InteractionAction,
  InteractionReply,
  InteractionView,
  MessageAction,
  ViewSubmission,
} from "@avazal/schema/slack/interactions";
import type { ModalView } from "@avazal/schema/slack/views";
import { submissionOf } from "@avazal/slack/mapping/interactions/submissions";
import {
  DESCRIBE_BLOCK,
  DESCRIBE_CANCEL,
  renderDescribeCancelled,
} from "@avazal/slack/render/describe";
import {
  askHeaderBlocks,
  editDraftModal,
  pickAgentModal,
  ShortcutChoice,
  type ShortcutPicks,
  shortcutModal,
} from "@avazal/slack/render/modals";
import {
  Array as Arr,
  Context,
  Duration,
  Effect,
  Either,
  Layer,
  Match,
  Option,
  Schema,
} from "effect";

export type InteractionResult = Option.Option<InteractionReply>;

export interface IntentContext {
  readonly member: Member;
  readonly workspaceId: ChatWorkspaceId;
}

export class AssistantPicks extends Context.Tag(
  "@avazal/server/AssistantPicks"
)<
  AssistantPicks,
  {
    readonly forAsk: (
      member: Member,
      ref: MessageRef
    ) => Effect.Effect<ShortcutPicks>;
  }
>() {}

export const AssistantPicksNone = Layer.succeed(AssistantPicks, {
  forAsk: () => Effect.succeed({ agents: [], issues: [], ships: [] }),
});

export class AssistantIntents extends Context.Tag(
  "@avazal/server/AssistantIntents"
)<
  AssistantIntents,
  {
    readonly handle: (
      interaction: Interaction,
      context: IntentContext
    ) => Effect.Effect<InteractionResult>;
  }
>() {}

type OpenModal = Extract<AssistantIntent, { readonly _tag: "OpenModal" }>;

const INLINE_BUDGET = Duration.seconds(2);
const SHORTCUT_CALLBACK = "avazal_actions";
const HEADER_BLOCKS = ["ask-meta", "ask-quote"];
const ASK_BLOCK_PREFIX = "ask:";

const withBlockRef = (action: AskAction, blockId: string) =>
  blockId.startsWith(ASK_BLOCK_PREFIX)
    ? withAskRef(action, blockId)
    : Either.right(action);

const submissionClick = ({ id, hash }: InteractionView) =>
  hash === undefined ? undefined : `${id}:${hash}`;

const decodeIntent = Schema.decodeUnknownOption(
  Schema.parseJson(AssistantIntent)
);
const decodeChoice = Schema.decodeUnknownOption(ShortcutChoice);
const decodeBlock = Schema.decodeUnknownOption(ModalBlock);
const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

const none = Option.none<InteractionReply>();

const skipped = (reason: string) =>
  Effect.as(
    Effect.logInfo("slack interaction skipped").pipe(
      Effect.annotateLogs({ reason })
    ),
    none
  );

const rawValue = (action: InteractionAction) =>
  action.value ?? action.selected_option?.value;

const headerOf = (view: InteractionView) =>
  Arr.filterMap(view.blocks ?? [], (raw) =>
    Option.filter(decodeBlock(raw), (block) =>
      HEADER_BLOCKS.includes(block.block_id ?? "")
    )
  );

export const AssistantIntentsLive = Layer.effect(
  AssistantIntents,
  Effect.gen(function* () {
    const queue = yield* AmbientQueue;
    const surfaces = yield* SlackSurfaces;
    const actors = yield* SlackActors;
    const picks = yield* AssistantPicks;
    const edits = yield* DraftEdits;

    const inline = <A>(name: string, effect: Effect.Effect<A, unknown>) =>
      effect.pipe(
        Effect.timeoutTo({
          duration: INLINE_BUDGET,
          onTimeout: () => Effect.logWarning(`${name} ran past Slack's window`),
          onSuccess: () => Effect.void,
        }),
        Effect.flatten,
        Effect.catchAll((error) =>
          Effect.logWarning(`${name} failed`).pipe(
            Effect.annotateLogs({ error: String(error) })
          )
        ),
        Effect.as(none)
      );

    const enqueue = (
      member: Member,
      actions: readonly AskAction[],
      clickId?: string
    ) =>
      Effect.as(
        queue
          .enqueue(
            actions.map((action) => ({
              _tag: "RunAssistantCall" as const,
              actor: member,
              action,
              ...(clickId === undefined ? {} : { clickId }),
            }))
          )
          .pipe(Effect.orDie),
        none
      );

    const shortcutView = (
      member: Member,
      ref: MessageRef,
      header: readonly ModalBlock[],
      choice: ShortcutChoice
    ): Effect.Effect<ModalView> =>
      Effect.map(picks.forAsk(member, ref), (found) =>
        shortcutModal({ choice, header, picks: found, ref })
      );

    const modalFor = (
      member: Member,
      intent: OpenModal
    ): Effect.Effect<Option.Option<ModalView>> => {
      const ref = intent.ref;
      if (ref === undefined) {
        return Effect.succeedNone;
      }
      switch (intent.kind) {
        case "shortcut":
          return Effect.asSome(shortcutView(member, ref, [], "claim"));
        case "pick_agent":
          return Effect.map(picks.forAsk(member, ref), ({ agents }) =>
            Option.some(pickAgentModal({ header: [], agents, ref }))
          );
        case "edit_draft":
          return intent.draftId === undefined
            ? Effect.succeedNone
            : Effect.map(
                edits.forEdit(member, intent.draftId),
                Option.map(editDraftModal)
              );
        default:
          return intent.kind satisfies never;
      }
    };

    const openFor = (
      triggerId: BlockActions["trigger_id"],
      { workspaceId }: IntentContext,
      view: Effect.Effect<Option.Option<ModalView>>
    ) =>
      inline(
        "views.open",
        Effect.flatMap(
          view,
          Option.match({
            onNone: () => Effect.logInfo("no modal for this action"),
            onSome: (modal) =>
              surfaces.openModal(workspaceId, triggerId, modal),
          })
        )
      );

    const inDescribeReply = (
      payload: BlockActions,
      action: InteractionAction
    ) =>
      action.block_id === DESCRIBE_BLOCK &&
      payload.channel !== undefined &&
      payload.message !== undefined
        ? Option.some({
            channel: ExternalId.make(payload.channel.id),
            ts: ExternalId.make(payload.message.ts),
          })
        : Option.none();

    const describeStep = (call: AskAction): Option.Option<DescribeStep> => {
      switch (call.tool) {
        case "triggers_create":
          return Option.map(decodeDraft(call.input), (draft) => ({
            _tag: "Save" as const,
            draft,
          }));
        case "triggers_describe":
          return typeof call.input.text === "string"
            ? Option.some({ _tag: "Describe" as const, text: call.input.text })
            : Option.none();
        default:
          return Option.none();
      }
    };

    const describeClick = (
      payload: BlockActions,
      action: InteractionAction,
      call: AskAction,
      context: IntentContext
    ) =>
      Option.map(inDescribeReply(payload, action), (dm) =>
        Option.match(describeStep(call), {
          onNone: () => skipped("undecodable describe step"),
          onSome: (step) =>
            Effect.as(
              queue
                .enqueue([
                  {
                    _tag: "DescribeInDm",
                    actor: context.member,
                    workspaceId: context.workspaceId,
                    userExternalId: payload.user.id,
                    ...dm,
                    step,
                    clickId: action.action_ts ?? action.action_id,
                  },
                ])
                .pipe(Effect.orDie),
              none
            ),
        })
      );

    const cancelDescribe = (
      payload: BlockActions,
      action: InteractionAction,
      context: IntentContext
    ) =>
      Option.match(inDescribeReply(payload, action), {
        onNone: () => skipped("cancel outside a DM"),
        onSome: (dm) =>
          inline(
            "chat.update",
            surfaces.updateBlocks(
              { workspaceId: context.workspaceId, ...dm },
              renderDescribeCancelled()
            )
          ),
      });

    const fromAction = (
      payload: BlockActions,
      action: InteractionAction,
      context: IntentContext
    ) =>
      Option.match(decodeIntent(rawValue(action)), {
        onNone: () => skipped("unknown action"),
        onSome: Match.valueTags({
          Call: ({ action: call }) =>
            Option.getOrElse(
              describeClick(payload, action, call, context),
              () =>
                Either.match(withBlockRef(call, action.block_id), {
                  onLeft: ({ reason }) => skipped(reason),
                  onRight: (merged) =>
                    enqueue(context.member, [merged], action.action_ts),
                })
            ),
          OpenModal: (intent) =>
            openFor(
              payload.trigger_id,
              context,
              modalFor(context.member, intent)
            ),
        }),
      });

    const switchShortcut = (
      view: InteractionView,
      action: InteractionAction,
      context: IntentContext
    ) => {
      const intent = decodeIntent(view.private_metadata);
      const choice = decodeChoice(rawValue(action));
      if (
        Option.isNone(intent) ||
        intent.value._tag !== "OpenModal" ||
        intent.value.ref === undefined ||
        Option.isNone(choice)
      ) {
        return skipped("unknown shortcut choice");
      }
      return inline(
        "views.update",
        Effect.flatMap(
          shortcutView(
            context.member,
            intent.value.ref,
            headerOf(view),
            choice.value
          ),
          (modal) => surfaces.updateModal(context.workspaceId, view.id, modal)
        )
      );
    };

    const blockActions = (payload: BlockActions, context: IntentContext) =>
      Option.match(Arr.head(payload.actions), {
        onNone: () => skipped("no action"),
        onSome: (action) => {
          if (action.action_id === DESCRIBE_CANCEL) {
            return cancelDescribe(payload, action, context);
          }
          return payload.view?.callback_id === "shortcut" &&
            action.block_id === "action"
            ? switchShortcut(payload.view, action, context)
            : fromAction(payload, action, context);
        },
      });

    const submission = (payload: ViewSubmission, context: IntentContext) =>
      Option.match(decodeIntent(payload.view.private_metadata), {
        onNone: () => skipped("undecodable modal"),
        onSome: Match.valueTags({
          Call: () => skipped("modal carries a call"),
          OpenModal: (intent) => {
            const submitted = submissionOf(intent, payload.view.state);
            switch (submitted._tag) {
              case "Call":
                return enqueue(
                  context.member,
                  submitted.actions,
                  submissionClick(payload.view)
                );
              case "Invalid":
                return Effect.succeed(
                  Option.some<InteractionReply>({
                    response_action: "errors",
                    errors: submitted.errors,
                  })
                );
              case "Skip":
                return skipped(submitted.reason);
              default:
                return submitted satisfies never;
            }
          },
        }),
      });

    const shortcut = (payload: MessageAction, context: IntentContext) =>
      payload.callback_id === SHORTCUT_CALLBACK
        ? Effect.flatMap(
            actors.conversation(context.workspaceId, payload.channel.id),
            Option.match({
              onNone: () => skipped("conversation not synced"),
              onSome: (conversationId) => {
                const ref: MessageRef = {
                  source: "chat",
                  conversationId,
                  id: payload.message.ts,
                };
                const header = askHeaderBlocks({
                  author: payload.message.user,
                  channel: payload.channel.id,
                  text: payload.message.text ?? "",
                  ts: payload.message.ts,
                });
                return openFor(
                  payload.trigger_id,
                  context,
                  Effect.asSome(
                    shortcutView(context.member, ref, header, "claim")
                  )
                );
              },
            })
          )
        : skipped("unknown shortcut");

    const handle = (interaction: Interaction, context: IntentContext) => {
      switch (interaction.type) {
        case "block_actions":
          return blockActions(interaction, context);
        case "view_submission":
          return submission(interaction, context);
        case "view_closed":
          return Effect.succeed(none);
        case "message_action":
          return shortcut(interaction, context);
        default:
          return interaction satisfies never;
      }
    };

    return AssistantIntents.of({
      handle: (interaction, context) =>
        handle(interaction, context).pipe(
          Effect.withSpan("AssistantIntents.handle"),
          Effect.annotateLogs({ interaction: interaction.type })
        ),
    });
  })
);
