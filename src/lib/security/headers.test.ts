import { describe, expect, it } from "vitest";
import { securityHeaders } from "./headers";

const csp = (url?: string, dev?: boolean) => securityHeaders(url, dev).find((h) => h.key === "Content-Security-Policy")!.value;

describe("securityHeaders", () => {
  it("n'autorise l'envoi de données que vers Vendia et sa base", () => {
    const connect = csp("https://base.supabase.co").split("; ").find((d) => d.startsWith("connect-src"));
    expect(connect).toBe("connect-src 'self' data: blob: https://base.supabase.co wss://base.supabase.co");
  });
  it("interdit d'afficher Vendia dans une autre page", () => {
    expect(csp()).toContain("frame-ancestors 'none'");
  });
  it("n'autorise eval qu'en développement", () => {
    expect(csp("https://base.supabase.co")).not.toContain("'unsafe-eval'");
    expect(csp("https://base.supabase.co", true)).toContain("'unsafe-eval'");
  });
});
