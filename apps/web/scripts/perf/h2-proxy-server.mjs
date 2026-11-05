import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { Agent, request as httpRequest } from "node:http";
import { createSecureServer } from "node:http2";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:3075");
const agent = new Agent({ keepAlive: true, maxSockets: 256 });
const DROPPED = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "host",
  "http2-settings",
  "proxy-connection",
]);

const dir = mkdtempSync(join(tmpdir(), "avazal-h2-"));
const key = join(dir, "key.pem");
const cert = join(dir, "cert.pem");
execFileSync(
  "openssl",
  [
    ...["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1"],
    ...["-keyout", key, "-out", cert, "-subj", "/CN=127.0.0.1"],
    ...["-addext", "subjectAltName=IP:127.0.0.1"],
  ],
  { stdio: "ignore" }
);
const spki = execFileSync("bash", [
  "-c",
  `openssl x509 -in "${cert}" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`,
])
  .toString()
  .trim();

const forwardedHeaders = (incoming) => {
  const headers = { host: origin.host };
  for (const [name, value] of Object.entries(incoming)) {
    if (!(name.startsWith(":") || DROPPED.has(name) || name === "referer")) {
      headers[name] = value;
    }
  }
  if (headers.origin !== undefined) {
    headers.origin = origin.origin;
  }
  return headers;
};

const server = createSecureServer(
  { key: readFileSync(key), cert: readFileSync(cert), allowHTTP1: true },
  (request, response) => {
    const upstream = httpRequest(
      {
        agent,
        host: origin.hostname,
        port: origin.port,
        method: request.method,
        path: request.url,
        headers: forwardedHeaders(request.headers),
      },
      (answer) => {
        const headers = {};
        for (const [name, value] of Object.entries(answer.headers)) {
          if (!DROPPED.has(name) && value !== undefined) {
            headers[name] = value;
          }
        }
        response.writeHead(answer.statusCode ?? 502, headers);
        answer.pipe(response);
      }
    );
    upstream.on("error", () => {
      if (!response.headersSent) {
        response.writeHead(502);
      }
      response.end();
    });
    response.on("close", () => {
      if (!response.writableFinished) {
        upstream.destroy();
      }
    });
    request.pipe(upstream);
  }
);

server.listen(0, "127.0.0.1", () => {
  const { port } = server.address();
  console.log(JSON.stringify({ spki, url: `https://127.0.0.1:${port}` }));
});
