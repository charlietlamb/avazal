import {
  type LabelColor,
  type SmartLabel,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";
import { Schema } from "effect";

const NAME_MAX = 32;
export const DESCRIPTION_MAX = 500;

export interface LabelFormValues {
  readonly color: LabelColor;
  readonly description: string;
  readonly name: string;
}

const boundedText = (max: number, empty: string) =>
  Schema.standardSchemaV1(
    Schema.Trim.pipe(
      Schema.nonEmptyString({ message: () => empty }),
      Schema.maxLength(max, {
        message: () => `Use ${max} characters or fewer`,
      })
    )
  );

export const nameValidator = boundedText(NAME_MAX, "Name the label");

export const descriptionValidator = boundedText(
  DESCRIPTION_MAX,
  "Describe what belongs in this label"
);

export const labelFormValues = (
  label: SmartLabel | null,
  color: LabelColor
): LabelFormValues => ({
  name: label?.name ?? "",
  description: label?.description ?? "",
  color: label?.color ?? color,
});

const decodeInput = Schema.decodeUnknownOption(SmartLabelInput);

export const toLabelInput = (values: LabelFormValues) => decodeInput(values);

export const sameInput = (
  left: SmartLabelInput,
  right: LabelFormValues
): boolean =>
  left.name === right.name.trim() &&
  left.description === right.description.trim();
