// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cspDirectives,
  cspHeader,
  newNonce,
  REACT_TIMING_SCRIPT,
  REACT_TIMING_SCRIPT_HASH,
} from "./csp";

describe("Content Security Policy (ADR 0034)", () => {
  const policy = cspDirectives("abc123");

  it("only runs scripts from this site, with the nonce, or the one hashed React script", () => {
    expect(policy["script-src"]).toEqual([
      "'self'",
      "'nonce-abc123'",
      `'${REACT_TIMING_SCRIPT_HASH}'`,
    ]);
    expect(policy["script-src"].join(" ")).not.toMatch(/unsafe-inline|unsafe-eval|strict-dynamic/);
  });

  it("allows eval only in development", () => {
    expect(cspDirectives("n", true)["script-src"]).toContain("'unsafe-eval'");
  });

  it("keeps connections, images and fonts to this site (plus Ably for real-time)", () => {
    expect(policy["connect-src"][0]).toBe("'self'");
    expect(policy["connect-src"].slice(1).every((h) => /ably/.test(h))).toBe(true);
    expect(policy["img-src"]).toEqual(["'self'", "blob:", "data:"]);
    expect(policy["font-src"]).toEqual(["'self'"]);
  });

  it("blocks framing, plugins, base hijacking and foreign form targets", () => {
    expect(policy["frame-ancestors"]).toEqual(["'none'"]);
    expect(policy["frame-src"]).toEqual(["'none'"]);
    expect(policy["object-src"]).toEqual(["'none'"]);
    expect(policy["base-uri"]).toEqual(["'self'"]);
    expect(policy["form-action"]).toEqual(["'self'"]);
  });

  it("is written as one header line", () => {
    expect(cspHeader("abc123")).toMatch(/^default-src 'self'; script-src 'self' 'nonce-abc123'/);
    expect(cspHeader("abc123")).not.toContain("\n");
  });

  it("makes a different, unguessable nonce each time", () => {
    const nonces = new Set(Array.from({ length: 50 }, newNonce));
    expect(nonces.size).toBe(50);
    for (const n of nonces) expect(n).toMatch(/^[A-Za-z0-9+/]{24}$/);
  });

  it("hashes exactly the script React writes, in every copy of React Next.js uses", () => {
    const hash = createHash("sha256").update(REACT_TIMING_SCRIPT).digest("base64");
    expect(`sha256-${hash}`).toBe(REACT_TIMING_SCRIPT_HASH);
    // If React changes this script, the policy would silently block it: fail here instead.
    for (const flavour of ["react-dom", "react-dom-experimental"]) {
      const file = join(
        process.cwd(),
        "node_modules/next/dist/compiled",
        flavour,
        "cjs/react-dom-server.node.production.js",
      );
      expect(readFileSync(file, "utf8"), flavour).toContain(REACT_TIMING_SCRIPT);
    }
  });
});
