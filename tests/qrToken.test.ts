import { describe, expect, it } from "vitest";
import { generateQrToken, verifyQrToken } from "@/lib/qrToken";

describe("token do QR code", () => {
  it("aceita um token gerado pelo servidor", () => {
    expect(verifyQrToken(generateQrToken("abc"))).toEqual({ valid: true, registrationId: "abc" });
  });

  it("recusa um token com a inscrição trocada", () => {
    const [, nonce, signature] = generateQrToken("abc").split(".");
    expect(verifyQrToken(`outra.${nonce}.${signature}`).valid).toBe(false);
  });

  it.each(["", "abc", "a.b", "a.b.c", "a.b.c.d"])("recusa o texto %j", (token) => {
    expect(verifyQrToken(token).valid).toBe(false);
  });
});
