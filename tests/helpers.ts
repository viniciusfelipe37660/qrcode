import { NextRequest } from "next/server";
import { vi } from "vitest";
import { createSessionToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateQrToken } from "@/lib/qrToken";

// Substitui os cookies do Next, que só existem dentro de uma requisição real
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}));

export const loginAs = (userId: string) => jar.set("session", createSessionToken(userId));
export const logout = () => jar.clear();

export function post(body: unknown, ip = "10.0.0.1") {
  return new NextRequest("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

export async function resetDatabase() {
  await prisma.checkIn.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}

let sequence = 0;

export function createUser() {
  sequence++;
  return prisma.user.create({
    data: { name: "Organizador", email: `org${sequence}@teste.com`, passwordHash: "x" },
  });
}

export function createEvent(organizerId: string, name = "Evento") {
  return prisma.event.create({ data: { name, startsAt: new Date(), organizerId } });
}

export function createRegistration(eventId: string) {
  sequence++;
  const id = `inscricao-${sequence}`;
  return prisma.registration.create({
    data: { id, name: "Ana", email: `ana${sequence}@teste.com`, eventId, token: generateQrToken(id) },
  });
}
