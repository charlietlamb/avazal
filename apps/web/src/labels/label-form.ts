import {
  LABEL_DESCRIPTION_MAX,
  LABEL_NAME_MAX,
  type LabelColor,
  type SmartLabel,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";
import { Schema } from "effect";

type LabelFormValues = typeof SmartLabelInput.Encoded;

const boundedText = (max: number, empty: string) =>
  Schema.standardSchemaV1(
    Schema.Trim.pipe(
      Schema.nonEmptyString({ message: () => empty }),
      Schema.maxLength(max, {
        message: () => `Use ${max} characters or fewer`,
      })
    )
  );

export const nameValidator = boundedText(LABEL_NAME_MAX, "Name the label");

export const descriptionValidator = boundedText(
  LABEL_DESCRIPTION_MAX,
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
