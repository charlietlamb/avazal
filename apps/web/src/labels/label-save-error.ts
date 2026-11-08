import { MAX_SMART_LABELS } from "@avazal/schema/mail/ai";
import {
  LabelLimitReached,
  LabelNameTaken,
} from "@avazal/schema/mail/api/labels";

const LIMIT_MESSAGE = `You have ${MAX_SMART_LABELS} labels. Delete one to add another.`;

export interface LabelSaveError {
  readonly message: string;
  readonly onName: boolean;
}

export const labelSaveError = (error: unknown): LabelSaveError | null => {
  if (error === null) {
    return null;
  }
  if (error instanceof LabelLimitReached) {
    return { message: LIMIT_MESSAGE, onName: false };
  }
  if (error instanceof LabelNameTaken) {
    return {
      message: "You already have a label with this name. Choose another.",
      onName: true,
    };
  }
  return {
    message: "Couldn't save. Check your connection and try again.",
    onName: false,
  };
};
