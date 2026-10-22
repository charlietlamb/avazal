export const errorTag = (error: unknown) =>
  typeof error === "object" && error !== null && "body" in error
    ? (error.body as { readonly _tag?: string } | null)?._tag
    : undefined;
