import type {
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";

export type LabelEditTarget = "new" | SmartLabelId;

export type LabelsState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "ready"; readonly labels: readonly SmartLabel[] };

export interface LabelSettingsActions {
  readonly edit: (target: LabelEditTarget | null) => void;
  readonly remove: (labelId: SmartLabelId) => Promise<void>;
  readonly retry: () => void;
  readonly save: (
    target: LabelEditTarget,
    input: SmartLabelInput
  ) => Promise<SmartLabel>;
}
