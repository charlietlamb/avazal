import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const MIN_BYTES = 1024;
const MAX_BYTES = 8 * 1024 * 1024;
const JSON_TYPE = /^application\/(?:[\w.-]+\+)?json\b/;

type Encoding = "br" | "gzip";

const PREFERENCE: readonly Encoding[] = ["br", "gzip"];

const encoders: Record<
  Encoding,
  (body: Uint8Array) => Uint8Array<ArrayBuffer>
> = {
  br: (body) =>
    brotliCompressSync(body, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: 1,
        [constants.BROTLI_PARAM_SIZE_HINT]: body.byteLength,
      },
    }),
  gzip: (body) => gzipSync(body, { level: 1 }),
};

const weightOf = (part: string): readonly [string, number] => {
  const [name = "", ...params] = part.split(";").map((piece) => piece.trim());
  const quality = params.find((param) => param.startsWith("q="));
  return [
    name.toLowerCase(),
    quality === undefined ? 1 : Number(quality.slice(2)),
  ];
};

export const negotiate = (accept: string | null): Encoding | undefined => {
  const weights = new Map((accept ?? "").split(",").map(weightOf));
  return PREFERENCE.find(
    (encoding) => (weights.get(encoding) ?? weights.get("*") ?? 0) > 0
  );
};

const compressible = (response: Response) => {
  const length = Number(response.headers.get("content-length"));
  return (
    response.body !== null &&
    !response.headers.has("content-encoding") &&
    JSON_TYPE.test(response.headers.get("content-type") ?? "") &&
    length >= MIN_BYTES &&
    length <= MAX_BYTES
  );
};

export const compress = async (request: Request, response: Response) => {
  if (!compressible(response)) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.append("vary", "accept-encoding");
  const encoding = negotiate(request.headers.get("accept-encoding"));
  const init = {
    status: response.status,
    statusText: response.statusText,
    headers,
  };
  if (encoding === undefined) {
    return new Response(response.body, init);
  }
  headers.set("content-encoding", encoding);
  headers.delete("content-length");
  return new Response(encoders[encoding](await response.bytes()), init);
};
