const PHOTO_HOSTS: Readonly<Record<string, string>> = {
  slack: "avatars.slack-edge.com",
  github: "avatars.githubusercontent.com",
  linear: "public.linear.app",
};

const SIZED: Readonly<Record<string, string>> = { github: "s" };
const SIZE = "96";

export const customPhotoUrl = (provider: string, image: string | undefined) => {
  if (image === undefined || !URL.canParse(image)) {
    return;
  }
  const url = new URL(image);
  if (url.protocol !== "https:" || PHOTO_HOSTS[provider] !== url.hostname) {
    return;
  }
  const size = SIZED[provider];
  if (size !== undefined) {
    url.searchParams.set(size, SIZE);
  }
  return url.href;
};
