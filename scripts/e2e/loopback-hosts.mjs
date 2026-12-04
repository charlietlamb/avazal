import dns from "node:dns";

const LOOPBACK = { address: "127.0.0.1", family: 4 };

const isLoopbackName = (hostname) =>
  typeof hostname === "string" && hostname.endsWith(".localhost");

const lookup = dns.lookup;
dns.lookup = function loopbackLookup(hostname, options, callback) {
  if (!isLoopbackName(hostname)) {
    return lookup.call(this, hostname, options, callback);
  }
  const done = typeof options === "function" ? options : callback;
  const all = typeof options === "object" && options?.all;
  process.nextTick(() =>
    all ? done(null, [LOOPBACK]) : done(null, LOOPBACK.address, LOOPBACK.family)
  );
};

const lookupPromise = dns.promises.lookup;
dns.promises.lookup = (hostname, options) =>
  isLoopbackName(hostname)
    ? Promise.resolve(options?.all ? [LOOPBACK] : LOOPBACK)
    : lookupPromise(hostname, options);
