export const IMAGE_PROXY_PATH = "/v1/mail/image";

export const IMAGE_URL_ATTRIBUTES = [
  "src",
  "srcset",
  "background",
  "poster",
] as const;

const SIGNED_IMAGE = new RegExp(`^${IMAGE_PROXY_PATH}/[\\w-]+\\?u=[\\w-]+$`);

/* A srcset URL runs to the next whitespace; trailing commas end the candidate. */
const SRCSET_CANDIDATE = /([^\s,](?:\S*[^\s,])?)(,+|[^,]*)/g;

export const isSignedImage = (value: string) => SIGNED_IMAGE.test(value);

export const srcsetUrls = (srcset: string): readonly string[] =>
  Array.from(srcset.matchAll(SRCSET_CANDIDATE), ([, url = ""]) => url);

export const mapSrcsetUrls = (srcset: string, map: (url: string) => string) =>
  srcset.replace(
    SRCSET_CANDIDATE,
    (_, url: string, rest: string) => `${map(url)}${rest}`
  );
