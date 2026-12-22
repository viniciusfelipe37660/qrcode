import { beforeEach, describe, expect, it } from "vitest";
import { consume, resetRateLimits } from "@/lib/rateLimit";

describe("limite de tentativas", () => {
  beforeEach(resetRateLimits);

  it("bloqueia ao passar do limite e libera quando a janela termina", () => {
    expect(consume("a", 2, 1000, 0).allowed).toBe(true);
    expect(consume("a", 2, 1000, 0).allowed).toBe(true);
    expect(consume("a", 2, 1000, 500)).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(consume("a", 2, 1000, 1000).allowed).toBe(true);
  });

  it("conta cada chave separadamente", () => {
    consume("a", 1, 1000, 0);
    expect(consume("b", 1, 1000, 0).allowed).toBe(true);
  });
});
