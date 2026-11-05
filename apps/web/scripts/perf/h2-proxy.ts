import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export interface H2Proxy {
  readonly spki: string;
  readonly url: string;
}

/* Production serves the web app over HTTP/2; the e2e stack speaks HTTP/1.1, whose six connections per host queue images behind API calls. */
export const startH2Proxy = (origin: string) =>
  new Promise<H2Proxy>((resolve, reject) => {
    const proxy = spawn(
      "node",
      [new URL("./h2-proxy-server.mjs", import.meta.url).pathname, origin],
      { stdio: ["ignore", "pipe", "inherit"] }
    );
    process.on("exit", () => proxy.kill());
    proxy.on("error", reject);
    createInterface({ input: proxy.stdout }).once("line", (line) =>
      resolve(JSON.parse(line) as H2Proxy)
    );
  });

/* Trusting the key, rather than ignoring certificate errors, keeps Chromium's HTTP cache on: it skips caching for sites with certificate errors. */
export const trustArgs = (spki: string) => [
  `--ignore-certificate-errors-spki-list=${spki}`,
];
