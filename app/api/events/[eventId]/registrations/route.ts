import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { generateQrToken } from "@/lib/qrToken";
import { getCurrentUserId } from "@/lib/auth";
import { rateLimit } from "@/lib/rateLimit";
import { cleanText, isEmail } from "@/lib/validation";

interface RouteParams {
  params: Promise<{ eventId: string }>;
}

/**
 * Inscrição pública em um evento (não exige login — é quem vai participar
 * do evento, não o organizador). Gera um token assinado e o QR code
 * correspondente, devolvidos na hora pro convidado guardar/imprimir.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  // Limite folgado: vários convidados podem se inscrever pela mesma rede
  const limited = rateLimit(request, "inscricao", 30, 10 * 60 * 1000);
  if (limited) return limited;

  const { eventId } = await params;

  const body = await request.json().catch(() => null);
  const name = cleanText(body?.name);
  const email = cleanText(body?.email)?.toLowerCase();

  if (!name || !email) {
    return NextResponse.json(
      { error: "Nome e email são obrigatórios" },
      { status: 400 }
    );
  }
  if (!isEmail(email)) {
    return NextResponse.json({ error: "Email inválido" }, { status: 400 });
  }

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  }

  // Id aleatório gerado aqui: o token depende dele, e o link do ingresso
  // (/ingresso/<id>) não pode ser adivinhável.
  const registrationId = randomUUID();
  const qrToken = generateQrToken(registrationId);

  // A trava faz inscrições simultâneas do mesmo email no mesmo evento
  // esperarem uma pela outra; é liberada sozinha no fim da transação.
  const registration = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${eventId}:${email}`}, 0))`;

    const existing = await tx.registration.findFirst({ where: { eventId, email } });
    if (existing) return null;

    return tx.registration.create({
      data: { id: registrationId, name, email, eventId, token: qrToken },
    });
  });

  if (!registration) {
    return NextResponse.json(
      {
        error:
          "Este email já está inscrito neste evento. Se perdeu o ingresso, peça o link ao organizador.",
      },
      { status: 409 }
    );
  }

  // Gera o QR code como imagem PNG codificada em base64 (data URL),
  // pronta pra exibir direto num <img> no frontend, sem precisar de outro arquivo.
  const qrCodeDataUrl = await QRCode.toDataURL(qrToken, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
  });

  return NextResponse.json(
    {
      registrationId: registration.id,
      name: registration.name,
      email: registration.email,
      eventId: registration.eventId,
      eventName: event.name,
      qrCodeDataUrl,
    },
    { status: 201 }
  );
}

/** Lista os inscritos de um evento — só o organizador dono do evento pode ver. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { eventId } = await params;

  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  }
  if (event.organizerId !== userId) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  const registrations = await prisma.registration.findMany({
    where: { eventId },
    orderBy: { createdAt: "asc" },
    include: { checkIn: true },
  });

  return NextResponse.json(registrations);
}
