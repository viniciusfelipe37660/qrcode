"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { badge, card, field, formatDate, primary, secondary } from "./ui";

type User = { id: string; name: string; email: string };
type EventItem = {
  id: string;
  name: string;
  location: string | null;
  startsAt: string;
  _count: { registrations: number };
};

export default function Home() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, []);

  if (user === undefined) {
    return <main className="p-8 text-slate-500">Carregando…</main>;
  }
  return user ? (
    <Dashboard user={user} onLogout={() => setUser(null)} />
  ) : (
    <Landing onAuth={setUser} />
  );
}

const STEPS = [
  {
    title: "Crie o evento",
    description: "Defina nome, data e local, e compartilhe o link de inscrição com os convidados.",
  },
  {
    title: "O convidado se inscreve",
    description: "Ele preenche nome e email e recebe na hora um ingresso com QR code único.",
  },
  {
    title: "Escaneie na porta",
    description: "Aponte a câmera do celular para o QR code e a entrada é confirmada em segundos.",
  },
];

const SECURITY = [
  {
    title: "Assinatura HMAC-SHA256",
    description:
      "Cada QR code carrega uma assinatura gerada no servidor. Sem o segredo, é impossível forjar um ingresso válido.",
  },
  {
    title: "Uso único garantido",
    description:
      "O check-in roda em transação no banco: duas leituras simultâneas do mesmo QR nunca liberam duas entradas.",
  },
  {
    title: "Sessão protegida",
    description:
      "Login com cookie httpOnly, senha com bcrypt e comparação de assinatura em tempo constante contra timing attacks.",
  },
];

function Landing({ onAuth }: { onAuth: (u: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res || !res.ok) return setError(data?.error ?? "Falha de conexão com o servidor");
    onAuth(data);
  }

  return (
    <main>
      {/* Hero */}
      <section className="hero-glow">
        <div className="mx-auto grid w-full max-w-6xl gap-14 px-6 pb-16 pt-14 md:grid-cols-[1.15fr_1fr] md:items-center md:pt-20">
          <div>
            <span className={badge}>QR code assinado no servidor · uso único</span>
            <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-slate-900 md:text-5xl">
              Check-in de eventos com QR code que{" "}
              <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
                não dá para forjar
              </span>
              .
            </h1>
            <p className="mt-5 max-w-prose text-lg text-slate-600">
              Crie um evento, envie o link de inscrição e valide a entrada pela câmera do
              celular. Cada QR code é assinado no servidor e só vale uma vez — sem app extra,
              sem planilha na porta.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#comecar" className={primary}>
                Criar meu primeiro evento
              </a>
              <a href="#como-funciona" className={secondary}>
                Ver como funciona
              </a>
            </div>

            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-slate-200 pt-6">
              {[
                ["100%", "assinado no servidor"],
                ["1x", "uso por ingresso"],
                ["<1s", "para validar na porta"],
              ].map(([n, l]) => (
                <div key={l}>
                  <dt className="text-2xl font-semibold text-slate-900">{n}</dt>
                  <dd className="text-xs text-slate-500">{l}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div id="comecar" className={`${card} scroll-mt-24 p-6`}>
            <div className="mb-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError("");
                  }}
                  className={`rounded-md py-2 transition ${
                    mode === m ? "bg-white shadow-sm" : "text-slate-500"
                  }`}
                >
                  {m === "login" ? "Entrar" : "Criar conta"}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="space-y-3">
              {mode === "register" && (
                <input name="name" required placeholder="Nome" autoComplete="name" className={field} />
              )}
              <input name="email" type="email" required placeholder="Email" autoComplete="email" className={field} />
              <input
                name="password"
                type="password"
                required
                minLength={mode === "register" ? 8 : undefined}
                placeholder={mode === "register" ? "Senha (mínimo 8 caracteres)" : "Senha"}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                className={field}
              />
              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}
              <button disabled={busy} className={`${primary} w-full`}>
                {busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}
              </button>
            </form>
            <p className="mt-4 text-center text-xs text-slate-400">
              Só o organizador precisa de conta. Convidados se inscrevem sem login.
            </p>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="mx-auto w-full max-w-6xl scroll-mt-16 px-6 py-16">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Como funciona</h2>
        <p className="mt-2 max-w-xl text-2xl font-semibold tracking-tight text-slate-900">
          Três passos entre criar o evento e abrir a porta.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className={`${card} p-6`}>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mt-4 font-semibold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600">{s.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Segurança */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-6xl px-6 py-16">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Por baixo do capô</h2>
          <p className="mt-2 max-w-xl text-2xl font-semibold tracking-tight text-slate-900">
            Segurança pensada para não deixar ninguém furar a fila.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {SECURITY.map((s) => (
              <div key={s.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                <h3 className="font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{s.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Momento em que o painel abriu: separa eventos futuros dos já realizados
  const [now] = useState(() => Date.now());

  const load = useCallback(
    () =>
      fetch("/api/events").then(async (res) => {
        if (res.status === 401) return onLogout();
        setEvents(await res.json());
      }),
    [onLogout]
  );

  useEffect(() => {
    load().catch(() => setError("Não foi possível carregar os eventos"));
  }, [load]);

  const totalRegistrations = useMemo(
    () => events?.reduce((sum, e) => sum + e._count.registrations, 0) ?? 0,
    [events]
  );
  const upcoming = useMemo(
    () => events?.filter((e) => new Date(e.startsAt).getTime() > now).length ?? 0,
    [events, now]
  );

  async function createEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // datetime-local vem sem fuso; converter garante o horário certo no servidor
      body: JSON.stringify({ ...data, startsAt: new Date(data.startsAt).toISOString() }),
    }).catch(() => null);
    setBusy(false);
    if (!res || !res.ok) {
      const body = await res?.json().catch(() => ({}));
      return setError(body?.error ?? "Não foi possível criar o evento");
    }
    form.reset();
    load();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Seus eventos</h1>
          <p className="text-sm text-slate-500">Logado como {user.name}</p>
        </div>
        <button onClick={logout} className="text-sm font-medium text-slate-600 underline underline-offset-4 hover:text-indigo-700">
          Sair
        </button>
      </header>

      <div className="mb-8 grid grid-cols-3 gap-4">
        {[
          ["Eventos criados", events?.length ?? "—"],
          ["Inscritos no total", totalRegistrations],
          ["Eventos futuros", upcoming],
        ].map(([label, value]) => (
          <div key={label as string} className={`${card} p-4`}>
            <p className="text-2xl font-semibold text-slate-900">{value}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <form onSubmit={createEvent} className={`${card} h-fit space-y-3 p-5`}>
          <h2 className="font-semibold text-slate-900">Novo evento</h2>
          <input name="name" required placeholder="Nome do evento" className={field} />
          <input name="startsAt" type="datetime-local" required className={field} />
          <input name="location" placeholder="Local (opcional)" className={field} />
          <textarea name="description" rows={3} placeholder="Descrição (opcional)" className={field} />
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button disabled={busy} className={`${primary} w-full`}>
            {busy ? "Criando…" : "Criar evento"}
          </button>
        </form>

        <section>
          {events === null ? (
            <p className="text-slate-500">Carregando…</p>
          ) : events.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
              Você ainda não tem eventos. Crie o primeiro no formulário ao lado.
            </p>
          ) : (
            <ul className="space-y-3">
              {events.map((ev) => {
                const isPast = new Date(ev.startsAt).getTime() < now;
                return (
                  <li key={ev.id}>
                    <Link
                      href={`/eventos/${ev.id}`}
                      className={`${card} block p-5 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <h3 className="font-semibold text-slate-900">{ev.name}</h3>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isPast ? "bg-slate-100 text-slate-500" : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isPast ? "Realizado" : "Em breve"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {formatDate(ev.startsAt)}
                        {ev.location ? `, ${ev.location}` : ""}
                      </p>
                      <p className="mt-2 text-sm text-slate-500">{ev._count.registrations} inscritos</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
