export const ledgerConditionField = (
  semanticReady: boolean,
  existing: string | undefined
) => {
  if (semanticReady) {
    return { mode: "editable", value: existing ?? "" } as const;
  }

  return existing === undefined
    ? ({ mode: "hidden" } as const)
    : ({ mode: "readOnly", value: existing } as const);
};

export const ledgerConditionForDraft = (
  field: ReturnType<typeof ledgerConditionField>,
  edited: string | undefined
) => {
  switch (field.mode) {
    case "hidden":
      return {};
    case "readOnly":
      return { condition: field.value };
    case "editable": {
      const condition = edited === undefined ? field.value : edited.trim();
      return condition ? { condition } : {};
    }
    default:
      return field satisfies never;
  }
};
