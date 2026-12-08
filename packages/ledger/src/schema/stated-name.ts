const STATED = ["actorName", "authorName"] as const;

export const statedName = (data: unknown): string | undefined => {
  const fields = data as Record<string, unknown> | undefined;
  for (const field of STATED) {
    const name = fields?.[field];
    if (typeof name === "string" && name !== "") {
      return name;
    }
  }
};

export const statedImage = (data: unknown): string | undefined => {
  const image = (data as Record<string, unknown> | undefined)?.actorImage;
  return typeof image === "string" && image !== "" ? image : undefined;
};
