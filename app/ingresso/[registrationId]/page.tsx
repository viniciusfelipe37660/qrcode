"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { badge, card, formatDate, secondary } from "../../ui";

type Ticket = {
  name: string;
  eventName: string;
  startsAt: string;
  location: string | null;
  checkedInAt: string | null;
  qrCodeDataUrl: string;
};

export default function TicketPage() {
  const { registrationId } = useParams<{ registrationId: string }>();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetch(`/api/tickets/${registrationId}`)
      .then(async (r) => (r.ok ? setTicket(await r.json()) : setNotFound(true)))
      .catch(() => setNotFound(true));
  }, [registrationId]);

  if (notFound)
    return <main className="mx-auto max-w-md p-8 text-center text-slate-600">Ingresso não encontrado. Confira o link recebido.</main>;
  if (!ticket) return <main className="p-8 text-center text-slate-500">Carregando…</main>;

  return (
    <main className="mx-auto w-full max-w-md px-6 py-10">
      <div className="text-center">
        {ticket.checkedInAt ? (
          <span className={badge}>Entrada já confirmada</span>
        ) : (
          <span className={badge}>Ingresso válido</span>
        )}
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{ticket.eventName}</h1>
        <p className="mt-1 text-slate-600">
          {formatDate(ticket.startsAt)}
          {ticket.location ? `, ${ticket.location}` : ""}
        </p>
      </div>

      <section className={`${card} mt-6 overflow-hidden`}>
        <div className="p-6 text-center">
          <p className="font-medium text-slate-900">{ticket.name}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ticket.qrCodeDataUrl}
            alt="QR code de entrada"
            className={`mx-auto my-4 w-full max-w-72 ${ticket.checkedInAt ? "opacity-30" : ""}`}
          />
          <p className="text-sm text-slate-600">
            {ticket.checkedInAt
              ? `Ingresso já utilizado às ${new Date(ticket.checkedInAt).toLocaleTimeString("pt-BR")}`
              : "Mostre este QR code na entrada. Ele só funciona uma vez."}
          </p>
        </div>

        {/* Recorte de ingresso, só decorativo */}
        <div className="relative border-t border-dashed border-slate-300">
          <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-background" />
          <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-background" />
        </div>

        <div className="flex justify-center p-4">
          <a href={ticket.qrCodeDataUrl} download={`ingresso-${ticket.eventName}.png`} className={secondary}>
            Baixar QR code
          </a>
        </div>
      </section>

      <p className="mt-4 text-center text-xs text-slate-500">
        Guarde este link: seu QR code fica sempre disponível aqui.
      </p>
    </main>
  );
}
