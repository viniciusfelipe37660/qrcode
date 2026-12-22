"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { badge, card, field, formatDate, primary, secondary } from "../../ui";

type EventInfo = {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  startsAt: string;
};

type Ticket = {
  registrationId: string;
  name: string;
  eventName: string;
  qrCodeDataUrl: string;
};

export default function InscricaoPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/events/${eventId}`)
      .then(async (r) => {
        if (!r.ok) return setState("missing");
        setEvent(await r.json());
        setState("ready");
      })
      .catch(() => setState("missing"));
  }, [eventId]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch(`/api/events/${eventId}/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res || !res.ok) return setError(data?.error ?? "Não foi possível concluir a inscrição");
    setTicket(data);
  }

  if (state === "loading") return <main className="p-8 text-center text-slate-500">Carregando…</main>;
  if (state === "missing") {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="mb-4 text-slate-600">Evento não encontrado. Confira o link recebido.</p>
        <Link href="/" className="font-medium text-indigo-600 underline underline-offset-4">
          Ir para o início
        </Link>
      </main>
    );
  }
  if (!event) return null;

  // Depois de inscrito, mostra o ingresso na hora — sem precisar recarregar a página.
  if (ticket) {
    return (
      <main className="mx-auto w-full max-w-md px-6 py-10 text-center">
        <span className={badge}>Inscrição confirmada</span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{ticket.eventName}</h1>

        <section className={`${card} mt-6 p-6`}>
          <p className="font-medium text-slate-900">{ticket.name}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ticket.qrCodeDataUrl}
            alt="QR code de entrada"
            className="mx-auto my-4 w-full max-w-72"
          />
          <p className="text-sm text-slate-600">
            Mostre este QR code na entrada. Ele só funciona uma vez.
          </p>
        </section>

        <div className="mt-4 flex flex-col gap-2">
          <a
            href={ticket.qrCodeDataUrl}
            download={`ingresso-${ticket.eventName}.png`}
            className={secondary}
          >
            Baixar QR code
          </a>
          <Link href={`/ingresso/${ticket.registrationId}`} className="text-xs text-slate-500 underline underline-offset-4">
            Guardar este link para acessar o ingresso depois
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-6 py-10">
      <span className={badge}>Inscrição gratuita</span>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{event.name}</h1>
      <p className="mt-1 text-slate-600">
        {formatDate(event.startsAt)}
        {event.location ? `, ${event.location}` : ""}
      </p>
      {event.description && <p className="mt-3 text-sm text-slate-600">{event.description}</p>}

      <form onSubmit={submit} className={`${card} mt-6 space-y-3 p-5`}>
        <h2 className="font-semibold text-slate-900">Seus dados</h2>
        <input name="name" required placeholder="Nome completo" autoComplete="name" className={field} />
        <input name="email" type="email" required placeholder="Email" autoComplete="email" className={field} />
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <button disabled={busy} className={`${primary} w-full`}>
          {busy ? "Gerando ingresso…" : "Confirmar inscrição"}
        </button>
        <p className="text-center text-xs text-slate-400">
          Você recebe o QR code de entrada assim que confirmar.
        </p>
      </form>
    </main>
  );
}
