export const splitFileName = (filename: string) => {
  const dot = filename.lastIndexOf(".");
  return dot > 0
    ? { stem: filename.slice(0, dot), extension: filename.slice(dot) }
    : { stem: filename, extension: "" };
};

export const fileExtension = (filename: string) =>
  splitFileName(filename).extension.slice(1, 5).toUpperCase();

export const fileBadge = (name: string, fileType: string | null | undefined) =>
  fileExtension(name) || (fileType ?? "");
