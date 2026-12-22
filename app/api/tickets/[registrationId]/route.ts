import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: Promise<{ registrationId: string }>;
}

/**
 * Ingresso público: quem tem o link (id da inscrição) vê o próprio QR code
 * quantas vezes quiser, sem precisar baixar a imagem.
 */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { registrationId } = await params;

  const registration = await prisma.registration.findUnique({
    where: { id: registrationId },
    include: { event: true, checkIn: true },
  });
  if (!registration) {
    return NextResponse.json({ error: "Ingresso não encontrado" }, { status: 404 });
  }

  const qrCodeDataUrl = await QRCode.toDataURL(registration.token, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 480,
  });

  return NextResponse.json({
    name: registration.name,
    eventName: registration.event.name,
    startsAt: registration.event.startsAt,
    location: registration.event.location,
    checkedInAt: registration.checkIn?.checkedAt ?? null,
    qrCodeDataUrl,
  });
}