import { beforeEach, describe, expect, it } from "vitest";
import { createEvent, createUser, post, resetDatabase } from "./helpers";
import { POST } from "@/app/api/events/[eventId]/registrations/route";
import { GET as getTicket } from "@/app/api/tickets/[registrationId]/route";
import { prisma } from "@/lib/prisma";
import { verifyQrToken } from "@/lib/qrToken";
import { resetRateLimits } from "@/lib/rateLimit";

describe("inscrição pública", () => {
  let eventId: string;
  const register = (body: unknown, id = eventId) =>
    POST(post(body), { params: Promise.resolve({ eventId: id }) });

  beforeEach(async () => {
    resetRateLimits();
    await resetDatabase();
    eventId = (await createEvent((await createUser()).id)).id;
  });

  it("gera um ingresso assinado que pode ser reaberto pelo link", async () => {
    const res = await register({ name: "Ana", email: "ana@teste.com" });
    expect(res.status).toBe(201);
    const { registrationId } = await res.json();

    const saved = await prisma.registration.findUniqueOrThrow({ where: { id: registrationId } });
    expect(verifyQrToken(saved.token)).toEqual({ valid: true, registrationId });

    const ticket = await getTicket(post({}), { params: Promise.resolve({ registrationId }) });
    expect(ticket.status).toBe(200);
    expect((await ticket.json()).qrCodeDataUrl).toMatch(/^data:image\/png/);
  });

  it("recusa o mesmo email no mesmo evento, sem diferenciar maiúsculas", async () => {
    await register({ name: "Ana", email: "ana@teste.com" });
    expect((await register({ name: "Ana", email: " ANA@teste.com " })).status).toBe(409);
  });

  it("aceita o mesmo email em outro evento", async () => {
    const other = await createEvent((await createUser()).id);
    await register({ name: "Ana", email: "ana@teste.com" });
    expect((await register({ name: "Ana", email: "ana@teste.com" }, other.id)).status).toBe(201);
  });

  it("cria uma só inscrição quando o formulário é enviado várias vezes ao mesmo tempo", async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => register({ name: "Ana", email: "ana@teste.com" }))
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await prisma.registration.count()).toBe(1);
  });

  it.each([
    [{ name: "Ana" }],
    [{ name: "Ana", email: "invalido" }],
    [{ name: 1, email: { a: 1 } }],
    [null],
  ])("recusa dados inválidos: %j", async (body) => {
    expect((await register(body)).status).toBe(400);
  });

  it("devolve 404 para evento inexistente", async () => {
    expect((await register({ name: "Ana", email: "ana@teste.com" }, "nada")).status).toBe(404);
  });
});
