import { describe, expect, it } from "vitest";
import { loginErrorMessage, loginReason, messageForReason, readLinkHash, resetErrorMessage } from "./messages";

describe("messages de connexion", () => {
  it("n’accuse le mot de passe que lorsqu’il est refusé", () => {
    expect(loginErrorMessage({ code: "invalid_credentials", status: 400 })).toContain("Choisir un nouveau mot de passe");
    expect(loginErrorMessage({ status: 429 })).toContain("Trop d’essais");
    expect(loginErrorMessage({ status: 500 })).toContain("ce n’est pas votre mot de passe");
  });
  it("garde la raison quand la page se recharge", () => {
    expect(messageForReason(loginReason({ code: "invalid_credentials", status: 400 }))).toContain("Choisir un nouveau mot de passe");
    expect(messageForReason(loginReason({ status: 429 }))).toContain("Trop d’essais");
    expect(messageForReason(loginReason({ status: 500 }))).toContain("ce n’est pas votre mot de passe");
    expect(messageForReason("<b>autre</b>")).toBeUndefined();
  });
  it("explique la limite d’e-mails", () => {
    expect(resetErrorMessage({ code: "over_email_send_rate_limit" })).toContain("déjà");
  });
});

describe("lien reçu par e-mail", () => {
  const jwt = `x.${btoa(JSON.stringify({ email: "a@b.fr" })).replace(/=+$/, "")}.y`;
  it("lit les jetons et l’adresse", () => {
    expect(readLinkHash(`#access_token=${jwt}&refresh_token=r1&type=recovery`)).toEqual({ ok: true, accessToken: jwt, refreshToken: "r1", email: "a@b.fr" });
  });
  it("reconnaît un lien expiré ou vide", () => {
    expect(readLinkHash("#error=access_denied&error_code=otp_expired")).toEqual({ ok: false });
    expect(readLinkHash("")).toEqual({ ok: false });
  });
});
