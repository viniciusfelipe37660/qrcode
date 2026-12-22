"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { card, formatDate, ghost, initials, primary, secondary } from "../../ui";

type EventItem = {
  id: string;
  name: string;
  location: string | null;
  startsAt: string;
};
type Registration = {
  id: string;
  name: string;
  email: string;
  status: "PENDING" | "CHECKED_IN";
  checkIn: { checkedAt: string } | null;
};

const REFRESH_MS = 10_000;

export default function EventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "denied" | "missing">("loading");
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => Promise.all([
    fetch("/api/events"),
    fetch(`/api/events/${eventId}/registrations`),
  ]).then(async ([evRes, regRes]) => {
    if (evRes.status === 401 || regRes.status === 401 || regRes.status === 403) {
      return setState("denied");
    }
    const events: EventItem[] = await evRes.json();
    const found = events.find((e) => e.id === eventId);
    if (!found) return setState("missing");
    setEvent(found);
    setRegs(await regRes.json());
    setState("ready");
  }), [eventId]);

  useEffect(() => {
    load().catch(() => setState("missing"));

    // Mantém a lista em dia enquanto o scanner roda em outro aparelho.
    // Uma falha isolada aqui é ignorada: a próxima tentativa atualiza.
    const id = setInterval(() => {
      if (!document.hidden) load().catch(() => {});
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/inscricao/${eventId}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (state === "loading") return <main className="p-8 text-slate-500">Carregando…</main>;
  if (state !== "ready" || !event) {
    return (
      <main className="mx-auto max-w-xl p-8">
        <p className="mb-4">
          {state === "denied"
            ? "Entre na sua conta para ver este evento."
            : "Evento não encontrado."}
        </p>
        <Link href="/" className="font-medium text-indigo-600 underline underline-offset-4">
          Ir para o início
        </Link>
      </main>
    );
  }

  const present = regs.filter((r) => r.status === "CHECKED_IN").length;
  const pct = regs.length ? Math.round((present / regs.length) * 100) : 0;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Link href="/" className={ghost}>
        ← Voltar aos eventos
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{event.name}</h1>
      <p className="mt-1 text-slate-600">
        {formatDate(event.startsAt)}
        {event.location ? `, ${event.location}` : ""}
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/checkin/${eventId}`} className={primary}>
          Abrir scanner de check-in
        </Link>
        <button onClick={copyLink} className={secondary}>
          {copied ? "Link copiado ✓" : "Copiar link de inscrição"}
        </button>
        <button onClick={() => load()} className={`${ghost} px-2 py-2.5`}>
          Atualizar lista
        </button>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-4">
        <div className={`${card} p-4`}>
          <p className="text-2xl font-semibold text-slate-900">{regs.length}</p>
          <p className="text-xs text-slate-500">inscritos</p>
        </div>
        <div className={`${card} p-4`}>
          <p className="text-2xl font-semibold text-emerald-700">{present}</p>
          <p className="text-xs text-slate-500">já entraram</p>
        </div>
        <div className={`${card} p-4`}>
          <p className="text-2xl font-semibold text-slate-900">{pct}%</p>
          <p className="text-xs text-slate-500">taxa de presença</p>
        </div>
      </div>

      {regs.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
          Ninguém se inscreveu ainda. Copie o link de inscrição e envie aos convidados.
        </p>
      ) : (
        <div className={`${card} mt-6 overflow-x-auto`}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Convidado</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Entrada</th>
                <th className="px-4 py-3 font-medium">Ingresso</th>
              </tr>
            </thead>
            <tbody>
              {regs.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                        {initials(r.name)}
                      </span>
                      {r.name}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.email}</td>
                  <td className="px-4 py-3">
                    {r.checkIn ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        Confirmada às {new Date(r.checkIn.checkedAt).toLocaleTimeString("pt-BR")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                        Pendente
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/ingresso/${r.id}`} target="_blank" className={ghost}>
                      Abrir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
