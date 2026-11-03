import net from "node:net";

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost", "0.0.0.0", "::"]);
const allowed = new Set([
  ...LOOPBACK,
  ...(process.env.E2E_OFFLINE_ALLOW ?? "").split(",").filter(Boolean),
]);

const isLoopback = (host) =>
  host === undefined ||
  host === null ||
  host === "" ||
  allowed.has(host) ||
  host.startsWith("127.") ||
  host.endsWith(".localhost");

const block = (host, via) => {
  const message = `offline guard blocked ${via} to ${host}`;
  process.stderr.write(`${message}\n`);
  return new Error(message);
};

const hostOf = (args) => {
  const [first, second] = args;
  if (Array.isArray(first)) {
    return hostOf(first);
  }
  if (typeof first === "object" && first !== null) {
    return first.path === undefined ? first.host : undefined;
  }
  if (typeof first === "string" && Number.isNaN(Number(first))) {
    return;
  }
  return typeof second === "string" ? second : "localhost";
};

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  const host = hostOf(args);
  if (!isLoopback(host)) {
    throw block(host, "socket");
  }
  return connect.apply(this, args);
};

const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (
    !["http:", "https:", "ws:", "wss:"].includes(url.protocol) ||
    isLoopback(url.hostname.replace(/^\[|\]$/g, ""))
  ) {
    return originalFetch(input, init);
  }
  return Promise.reject(block(url.hostname, "fetch"));
};
