import type {
  LedgerGmailWhen,
  LedgerTrigger,
  LedgerTriggerDraft,
} from "@avazal/ledger/schema/trigger";
import type {
  TriggerDraft as WorkspaceDraft,
  ReportRoute as WorkspaceRoute,
  TriggerSource as WorkspaceSource,
  Trigger as WorkspaceTrigger,
} from "@avazal/schema/ambient/triggers/trigger";

export type TriggerSource = WorkspaceSource | typeof LedgerGmailWhen.Type;
export type SourceTag = TriggerSource["_tag"];
export type SourceOf<T extends SourceTag> = Extract<
  TriggerSource,
  { readonly _tag: T }
>;

export type ReportRoute =
  | WorkspaceRoute
  | Extract<
      LedgerTriggerDraft["routes"][number],
      { readonly _tag: "InAvazal" }
    >;

export interface WhenSources {
  readonly sources: readonly TriggerSource[];
}

interface TriggerWhen {
  readonly fitsPrompt: boolean;
  readonly sources: readonly [TriggerSource, ...TriggerSource[]];
}

export type TriggerDraft = Omit<WorkspaceDraft, "routes" | "when"> & {
  readonly routes?: readonly ReportRoute[];
  readonly when: TriggerWhen;
};

export type Trigger = Omit<WorkspaceTrigger, "routes" | "when"> & {
  readonly postIn?: LedgerTrigger["postIn"];
  readonly routes: readonly ReportRoute[];
  readonly when: TriggerWhen;
};

export const isWorkspaceDraft = (
  draft: TriggerDraft
): draft is WorkspaceDraft =>
  draft.when.sources.every(({ _tag }) => _tag !== "GmailReceived") &&
  (draft.routes?.every(({ _tag }) => _tag !== "InAvazal") ?? true);
