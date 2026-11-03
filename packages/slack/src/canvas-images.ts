const SLACK_FILE_URL =
  /^https:\/\/[a-z0-9-]+\.slack\.com\/files\/[A-Z0-9]+\/(F[A-Z0-9]+)(?:\/|$)/;
const SLACK_USER_CARD_URL =
  /^https:\/\/[a-z0-9-]+\.slack\.com\/team\/U[A-Z0-9]+$/;

export const slackFileImageId = (url: string): string | undefined =>
  SLACK_FILE_URL.exec(url)?.[1];

export const isSlackEmbedUrl = (url: string): boolean =>
  slackFileImageId(url) !== undefined || SLACK_USER_CARD_URL.test(url);
