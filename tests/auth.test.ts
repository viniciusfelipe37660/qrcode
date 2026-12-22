import { beforeEach, describe, expect, it } from "vitest";
import { post, resetDatabase } from "./helpers";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as register } from "@/app/api/auth/register/route";
import { resetRateLimits } from "@/lib/rateLimit";

const account = { name: "Bia", email: "bia@teste.com", password: "senha-de-teste" };

describe("contas", () => {
  beforeEach(async () => {
    resetRateLimits();
    await resetDatabase();
  });

  it("cria a conta e entra com ela", async () => {
    expect((await register(post(account))).status).toBe(201);
    expect((await login(post(account))).status).toBe(200);
  });

  it("não devolve o hash da senha", async () => {
    expect(await (await register(post(account))).text()).not.toContain("passwordHash");
  });

  it("recusa senha errada e senha que não é texto", async () => {
    await register(post(account));
    expect((await login(post({ ...account, password: "errada" }))).status).toBe(401);
    expect((await login(post({ ...account, password: 12345678 }))).status).toBe(400);
  });

  it("bloqueia o IP depois de 10 tentativas, sem afetar os outros", async () => {
    const attempt = (ip: string) => login(post({ email: "x@teste.com", password: "errada" }, ip));
    for (let i = 0; i < 10; i++) expect((await attempt("1.1.1.1")).status).toBe(401);

    const blocked = await attempt("1.1.1.1");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await attempt("2.2.2.2")).status).toBe(401);
  });
});
