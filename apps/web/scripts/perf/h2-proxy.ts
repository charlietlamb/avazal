import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export interface H2Proxy {
  readonly spki: string;
  readonly url: string;
}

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

export const trustArgs = (spki: string) => [
  `--ignore-certificate-errors-spki-list=${spki}`,
];
