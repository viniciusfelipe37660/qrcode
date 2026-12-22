import { beforeEach, describe, expect, it } from "vitest";
import { createEvent, createRegistration, createUser, loginAs, logout, post, resetDatabase } from "./helpers";
import { POST } from "@/app/api/checkin/route";
import { prisma } from "@/lib/prisma";

describe("POST /api/checkin", () => {
  let organizerId: string;
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    organizerId = (await createUser()).id;
    eventId = (await createEvent(organizerId)).id;
    loginAs(organizerId);
  });

  it("confirma a entrada", async () => {
    const { id, token } = await createRegistration(eventId);
    const res = await POST(post({ token, eventId }));

    expect(res.status).toBe(200);
    const saved = await prisma.registration.findUnique({ where: { id }, include: { checkIn: true } });
    expect(saved?.status).toBe("CHECKED_IN");
    expect(saved?.checkIn).not.toBeNull();
  });

  it("recusa a segunda leitura do mesmo QR", async () => {
    const { token } = await createRegistration(eventId);
    await POST(post({ token, eventId }));
    const res = await POST(post({ token, eventId }));

    expect(res.status).toBe(409);
    expect((await res.json()).alreadyCheckedInAt).toBeTruthy();
  });

  it("libera só uma entrada quando o QR é lido várias vezes ao mesmo tempo", async () => {
    const { token } = await createRegistration(eventId);
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => POST(post({ token, eventId })))
    );

    expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await prisma.checkIn.count()).toBe(1);
  });

  it("recusa ingresso de outro evento do mesmo organizador", async () => {
    const other = await createEvent(organizerId, "Outro evento");
    const { token } = await createRegistration(other.id);
    const res = await POST(post({ token, eventId }));

    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("Outro evento");
    expect(await prisma.checkIn.count()).toBe(0);
  });

  it("recusa QR forjado", async () => {
    const { id } = await createRegistration(eventId);
    const res = await POST(post({ token: `${id}.abc.${"0".repeat(64)}`, eventId }));
    expect(res.status).toBe(400);
  });

  it("aceita a busca manual do organizador", async () => {
    const { id } = await createRegistration(eventId);
    const res = await POST(post({ registrationId: id, eventId }));
    expect(res.status).toBe(200);
  });

  it("recusa quem não é dono do evento", async () => {
    const { token } = await createRegistration(eventId);
    loginAs((await createUser()).id);
    expect((await POST(post({ token, eventId }))).status).toBe(403);
  });

  it("exige login", async () => {
    logout();
    expect((await POST(post({ token: "x", eventId }))).status).toBe(401);
  });

  it("exige o evento", async () => {
    const { token } = await createRegistration(eventId);
    expect((await POST(post({ token }))).status).toBe(400);
  });
});
