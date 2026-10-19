import type {
  LabelPreview,
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";

export type LabelEditTarget = "new" | SmartLabelId;

export type LabelsState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "ready"; readonly labels: readonly SmartLabel[] };

export interface PreviewResult {
  readonly input: SmartLabelInput;
  readonly preview: LabelPreview;
}

export interface LabelSettingsActions {
  readonly edit: (target: LabelEditTarget | null) => void;
  readonly preview: (input: SmartLabelInput) => Promise<LabelPreview>;
  readonly remove: (labelId: SmartLabelId) => Promise<void>;
  readonly retry: () => void;
  readonly save: (
    target: LabelEditTarget,
    input: SmartLabelInput
  ) => Promise<SmartLabel>;
}
