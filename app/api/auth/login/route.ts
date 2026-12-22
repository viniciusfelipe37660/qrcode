import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createSessionToken, setSessionCookie } from "@/lib/auth";
import { rateLimit } from "@/lib/rateLimit";
import { cleanText } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "login", 10, 15 * 60 * 1000);
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const email = cleanText(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email e senha são obrigatórios" },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });

  // Mensagem igual nos dois casos (email não existe / senha errada),
  // pra não revelar pra quem tenta login se aquele email tem conta.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json(
      { error: "Email ou senha inválidos" },
      { status: 401 }
    );
  }

  const token = createSessionToken(user.id);
  await setSessionCookie(token);

  return NextResponse.json({ id: user.id, name: user.name, email: user.email });
}
