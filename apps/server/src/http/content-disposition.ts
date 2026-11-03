const UNSAFE_FILENAME = /["\\\r\n]/g;
const NON_ASCII = /[^\x20-\x7e]/g;

export const contentDisposition = (
  disposition: "attachment" | "inline",
  filename: string
) =>
  `${disposition}; filename="${filename.replace(UNSAFE_FILENAME, "_").replace(NON_ASCII, "_")}"; filename*=UTF-8''${encodeURIComponent(filename).replaceAll("'", "%27")}`;

export const SANDBOXED_FILE_HEADERS = {
  "content-security-policy": "sandbox",
  "x-content-type-options": "nosniff",
};
