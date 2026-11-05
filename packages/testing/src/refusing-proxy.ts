import { createConnection, createServer, type Socket } from "node:net";
import { Effect } from "effect";

export interface RefusingProxy {
  readonly refused: () => number;
  readonly url: string;
}

const pipeTo = (socket: Socket, target: URL, open: Set<Socket>) => {
  const upstream = createConnection({
    host: target.hostname,
    port: Number(target.port || 5432),
  });
  open.add(upstream);
  socket.on("error", () => upstream.destroy());
  upstream.on("error", () => socket.destroy());
  socket.pipe(upstream).pipe(socket);
};

export const refusingProxy = (databaseUrl: string, refusals: number) =>
  Effect.acquireRelease(
    Effect.async<RefusingProxy & { readonly close: () => void }>((resume) => {
      const target = new URL(databaseUrl);
      const open = new Set<Socket>();
      let refused = 0;
      const server = createServer((socket) => {
        open.add(socket);
        if (refused < refusals) {
          refused += 1;
          socket.destroy();
          return;
        }
        pipeTo(socket, target, open);
      });
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        const proxied = new URL(databaseUrl);
        proxied.hostname = "127.0.0.1";
        proxied.port =
          typeof address === "object" && address ? String(address.port) : "";
        resume(
          Effect.succeed({
            url: proxied.toString(),
            refused: () => refused,
            close: () => {
              for (const socket of open) {
                socket.destroy();
              }
              server.close();
            },
          })
        );
      });
    }),
    (proxy) => Effect.sync(proxy.close)
  );
