export const adminStylesheet = () =>
  Bun.file(new URL("../dist/admin.css", import.meta.url));
