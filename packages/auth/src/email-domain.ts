const FREE_DOMAINS: ReadonlySet<string> = new Set([
  "aim.com",
  "aol.com",
  "duck.com",
  "fastmail.com",
  "fastmail.fm",
  "gmail.com",
  "googlemail.com",
  "hey.com",
  "hushmail.com",
  "icloud.com",
  "inbox.com",
  "mac.com",
  "mail.com",
  "mail.ru",
  "me.com",
  "msn.com",
  "pm.me",
  "posteo.de",
  "proton.me",
  "protonmail.ch",
  "protonmail.com",
  "qq.com",
  "rocketmail.com",
  "t-online.de",
  "tuta.io",
  "tutanota.com",
  "web.de",
  "ya.ru",
  "ymail.com",
  "zoho.com",
]);

const FREE_FAMILIES: ReadonlySet<string> = new Set([
  "gmx",
  "hotmail",
  "live",
  "outlook",
  "yahoo",
  "yandex",
  "zohomail",
]);

const COUNTRY_SUFFIX = /^[a-z]{2,3}(\.[a-z]{2,3})?$/;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export const emailDomain = (email: string): string | null => {
  const at = email.lastIndexOf("@");
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  return at > 0 && DOMAIN.test(domain) ? domain : null;
};

const isFreeFamily = (domain: string) => {
  const dot = domain.indexOf(".");
  return (
    FREE_FAMILIES.has(domain.slice(0, dot)) &&
    COUNTRY_SUFFIX.test(domain.slice(dot + 1))
  );
};

export const isFreeEmailDomain = (domain: string) =>
  FREE_DOMAINS.has(domain) || isFreeFamily(domain);

export const joinableDomain = (email: string): string | null => {
  const domain = emailDomain(email);
  return domain && !isFreeEmailDomain(domain) ? domain : null;
};
