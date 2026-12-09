const SLACK_LINK =
  /<(https:\/\/(?:[\w-]+\.)*slack\.com\/(?:app_redirect|archives)[^|>\s]*)\|([^>]+)>/gu;

export const keepSlackLinkLabels = (text: string) =>
  text.replace(SLACK_LINK, (link, url: string, label: string) =>
    label.startsWith("#") ? link : `${label} (<${url}|link>)`
  );
