const fetchOriginal = globalThis.fetch;
const googleToken = "https://oauth2.googleapis.com/token";

const targetOf = (url) => {
  if (url.href === googleToken) {
    const fake = new URL(process.env.GMAIL_TOKEN_URL ?? googleToken);
    return fake.hostname === "127.0.0.1" ? fake : url;
  }
  if (
    url.origin === process.env.E2E_WEB_URL &&
    url.hostname.endsWith(".localhost") &&
    url.pathname === "/api/auth/oauth2/link"
  ) {
    url.hostname = "127.0.0.1";
  }
  return url;
};

globalThis.fetch = (input, init) => {
  const source = input instanceof Request ? input.url : String(input);
  const url = URL.parse(source);
  if (url === null) {
    return fetchOriginal(input, init);
  }
  const target = targetOf(url).href;
  if (source === target) {
    return fetchOriginal(input, init);
  }
  return fetchOriginal(
    input instanceof Request ? new Request(target, input) : target,
    init
  );
};
