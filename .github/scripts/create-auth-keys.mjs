// Generates the deployment's Convex Auth signing keypair and stores it there,
// once. Convex Auth signs its own session tokens, so a deployment without
// these variables rejects every sign-in, including guest sign-in.
//
// The caller runs this only from the deploy workflow, with
// CONVEX_DEPLOY_KEY set, and only when the deployment has no key yet:
// rotating a live keypair would sign every current user out. The values are
// passed through temporary files, so they never appear on a command line or
// in the Actions log.

import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "gitbook-auth-keys-"));

function setVariable(name, value) {
  const file = join(dir, name);
  writeFileSync(file, value, { mode: 0o600 });
  try {
    execFileSync("npx", ["convex", "env", "set", name, "--from-file", file], {
      stdio: ["ignore", "inherit", "inherit"],
    });
  } finally {
    rmSync(file, { force: true });
  }
}

try {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  // Convex Auth reads the private key as a PKCS8 PEM whose newlines are
  // spaces, and the public half as a JWKS document.
  const pem = privateKey
    .export({ type: "pkcs8", format: "pem" })
    .trimEnd()
    .replace(/\n/g, " ");
  const jwk = publicKey.export({ format: "jwk" });
  setVariable("JWT_PRIVATE_KEY", pem);
  setVariable("JWKS", JSON.stringify({ keys: [{ use: "sig", ...jwk }] }));
  console.log("Created the deployment's auth signing keys.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
