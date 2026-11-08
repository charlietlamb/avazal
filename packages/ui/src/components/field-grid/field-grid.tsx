import { FieldGridField } from "@avazal/ui/components/field-grid/field-grid-field";
import { FieldGridLabel } from "@avazal/ui/components/field-grid/field-grid-label";
import { FieldGridRoot } from "@avazal/ui/components/field-grid/field-grid-root";
import { FieldGridValue } from "@avazal/ui/components/field-grid/field-grid-value";

export const FieldGrid = Object.assign(FieldGridRoot, {
  Field: FieldGridField,
  Label: FieldGridLabel,
  Value: FieldGridValue,
});
