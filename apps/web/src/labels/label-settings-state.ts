import type {
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";

export type LabelEditTarget = "new" | SmartLabelId;

export interface LabelSettingsActions {
  readonly edit: (target: LabelEditTarget | null) => void;
  readonly remove: (labelId: SmartLabelId) => Promise<void>;
  readonly save: (
    target: LabelEditTarget,
    input: SmartLabelInput
  ) => Promise<SmartLabel>;
}
