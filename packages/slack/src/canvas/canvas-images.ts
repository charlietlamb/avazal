const SLACK_FILE_URL =
  /^https:\/\/[a-z0-9-]+\.slack\.com\/files\/[A-Z0-9]+\/(F[A-Z0-9]+)(?:\/|$)/;
const SLACK_PRIVATE_FILE_URL =
  /^https:\/\/files\.slack\.com\/files-(?:pri|tmb)\/T[A-Z0-9]+-(F[A-Z0-9]+)\//;
const SLACK_USER_CARD_URL =
  /^https:\/\/[a-z0-9-]+\.slack\.com\/team\/U[A-Z0-9]+$/;
const IMAGE_SOURCE = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi;

export const slackFileImageId = (url: string): string | undefined =>
  SLACK_FILE_URL.exec(url)?.[1];

export const isSlackEmbedUrl = (url: string): boolean =>
  slackFileImageId(url) !== undefined || SLACK_USER_CARD_URL.test(url);

/* The Slack file behind an image in a canvas export, in either URL form. */
export const canvasImageFileId = (src: string): string | undefined =>
  slackFileImageId(src) ?? SLACK_PRIVATE_FILE_URL.exec(src)?.[1];

export const canvasImageFileIds = (html: string): ReadonlySet<string> =>
  new Set(
    [...html.matchAll(IMAGE_SOURCE)].flatMap(([, src = ""]) => {
      const fileId = canvasImageFileId(src);
      return fileId === undefined ? [] : [fileId];
    })
  );
