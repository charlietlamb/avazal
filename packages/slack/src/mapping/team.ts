export const teamIconUrl = (
  icon: Readonly<Record<string, unknown>> | undefined
) => {
  const url = icon?.image_132 ?? icon?.image_88 ?? icon?.image_68;
  return typeof url === "string" && icon?.image_default !== true ? url : null;
};
