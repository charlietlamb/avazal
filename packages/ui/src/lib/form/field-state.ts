import type { AnyFieldApi } from "@tanstack/react-form";

export const fieldErrorId = (name: string) => `${name}-error`;

export const fieldDescriptionId = (name: string) => `${name}-description`;

export const showsFieldError = (field: AnyFieldApi) =>
  field.state.meta.isTouched && field.state.meta.errors.length > 0;
