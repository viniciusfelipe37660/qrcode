import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyQrToken } from "@/lib/qrToken";
import { getCurrentUserId } from "@/lib/auth";
import { cleanText } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const eventId = cleanText(body?.eventId);
  const token = cleanText(body?.token, 500);
  const manualRegistrationId = cleanText(body?.registrationId);

  if (!eventId) {
    return NextResponse.json({ error: "Evento não informado" }, { status: 400 });
  }
  if (!token && !manualRegistrationId) {
    return NextResponse.json(
      { error: "Token ou inscrição não informados" },
      { status: 400 }
    );
  }

  // Duas formas de identificar quem está entrando:
  // 1) "token": veio do QR code (assinado, é o caminho normal).
  // 2) "registrationId": busca manual feita pelo organizador logado (QR
  //    ilegível, celular quebrado etc.) — só é aceito porque quem chama
  //    aqui já está autenticado como o dono do evento (checado abaixo).
  let targetRegistrationId = manualRegistrationId ?? "";
  if (token) {
    const result = verifyQrToken(token);
    if (!result.valid) {
      return NextResponse.json({ error: "QR code inválido" }, { status: 400 });
    }
    targetRegistrationId = result.registrationId;
  }

  const registration = await prisma.registration.findUnique({
    where: { id: targetRegistrationId },
    include: { event: true, checkIn: true },
  });

  if (!registration) {
    return NextResponse.json(
      { error: "Inscrição não encontrada" },
      { status: 404 }
    );
  }

  if (registration.event.organizerId !== userId) {
    return NextResponse.json(
      { error: "Sem permissão para este evento" },
      { status: 403 }
    );
  }

  // O QR é autêntico, mas foi emitido para outro evento do mesmo organizador
  if (registration.eventId !== eventId) {
    return NextResponse.json(
      { error: `Ingresso de outro evento: ${registration.event.name}` },
      { status: 422 }
    );
  }

  if (registration.checkIn) {
    return NextResponse.json(
      {
        error: "QR code já utilizado",
        name: registration.name,
        alreadyCheckedInAt: registration.checkIn.checkedAt,
      },
      { status: 409 }
    );
  }

  try {
    // create + update juntos: ou grava os dois ou nenhum
    const [checkIn] = await prisma.$transaction([
      prisma.checkIn.create({ data: { registrationId: registration.id } }),
      prisma.registration.update({
        where: { id: registration.id },
        data: { status: "CHECKED_IN" },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      name: registration.name,
      email: registration.email,
      eventName: registration.event.name,
      checkedAt: checkIn.checkedAt,
    });
  } catch (err) {
    // P2002 = violação de unique: outro scan do mesmo QR chegou primeiro
    if ((err as { code?: string }).code === "P2002") {
      const existing = await prisma.checkIn.findUnique({
        where: { registrationId: registration.id },
      });
      return NextResponse.json(
        {
          error: "QR code já utilizado",
          name: registration.name,
          alreadyCheckedInAt: existing?.checkedAt ?? new Date(),
        },
        { status: 409 }
      );
    }
    throw err;
  }
}
