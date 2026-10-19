import { exportJWK, generateKeyPair, SignJWT } from "jose";

const port = Number(process.argv[2] ?? 4592);
const { privateKey, publicKey } = await generateKeyPair("RS256");
const jwk = {
  ...(await exportJWK(publicKey)),
  kid: "lane",
  alg: "RS256",
  use: "sig",
};

Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/certs") {
      return Response.json({ keys: [jwk] });
    }
    const audience = url.searchParams.get("audience") ?? "";
    const email = url.searchParams.get("email") ?? "";
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ email, email_verified: true })
      .setProtectedHeader({ alg: "RS256", kid: "lane" })
      .setIssuer("https://accounts.google.com")
      .setAudience(audience)
      .setSubject(email)
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(privateKey);
    return new Response(token);
  },
});

console.log(`push signer http://127.0.0.1:${port}`);
