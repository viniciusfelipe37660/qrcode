"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { card, field, ghost, initials, primary, secondary } from "../../ui";

type ScanResult =
  | { status: "idle" }
  | { status: "success"; name: string; eventName: string }
  | { status: "duplicate"; name: string; checkedAt: string }
  | { status: "error"; message: string };

type FlashKind = "success" | "duplicate" | "error";

type HistoryItem = {
  id: string;
  status: FlashKind;
  name?: string;
  detail: string;
  time: string; // ISO
};

type Registration = {
  id: string;
  name: string;
  email: string;
  status: "PENDING" | "CHECKED_IN";
  checkIn: { checkedAt: string } | null;
};

type Scanner = { stop: () => Promise<void> };

// Mesmo QR ainda na mira da câmera: ignora repetição dentro desse período.
const SAME_TOKEN_COOLDOWN_MS = 4000;
// Tempo até o banner de resultado voltar ao neutro, pronto pro próximo scan.
const RESULT_RESET_MS = 4000;
// Duração do flash colorido em tela cheia.
const FLASH_MS = 1300;
const MAX_HISTORY = 12;
const MAX_SEARCH_RESULTS = 8;

const nowMs = () => Date.now();

export default function CheckinScannerPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;

  const scannerRef = useRef<Scanner | null>(null);
  const lastTokenRef = useRef<string | null>(null);
  const lastTokenAtRef = useRef(0);
  const inFlightRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState<ScanResult>({ status: "idle" });
  const [flash, setFlash] = useState<FlashKind | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const [registrations, setRegistrations] = useState<Registration[] | null>(null);
  const [search, setSearch] = useState("");
  const [manualBusyId, setManualBusyId] = useState<string | null>(null);

  const present = useMemo(
    () => registrations?.filter((r) => r.status === "CHECKED_IN").length ?? 0,
    [registrations]
  );
  const total = registrations?.length ?? 0;

  const searchResults = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term || !registrations) return [];
    return registrations
      .filter((r) => r.name.toLowerCase().includes(term) || r.email.toLowerCase().includes(term))
      .slice(0, MAX_SEARCH_RESULTS);
  }, [search, registrations]);

  const loadRegistrations = useCallback(
    () =>
      fetch(`/api/events/${eventId}/registrations`)
        .then(async (res) => {
          if (res.ok) setRegistrations(await res.json());
        })
        .catch(() => {
          // A lista de convidados é só um apoio (contador + busca manual) —
          // se falhar, o scanner por QR continua funcionando normalmente.
        }),
    [eventId]
  );

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  // Desliga a câmera ao sair da página
  useEffect(() => {
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  // Volta o banner pro estado neutro depois de um tempo, pronto pro próximo scan.
  useEffect(() => {
    if (result.status === "idle") return;
    const id = setTimeout(() => setResult({ status: "idle" }), RESULT_RESET_MS);
    return () => clearTimeout(id);
  }, [result]);

  // ---- feedback sonoro: gerado na hora via Web Audio, sem depender de arquivo nenhum ----
  function beep(pattern: Array<[frequency: number, durationMs: number]>) {
    try {
      if (!audioCtxRef.current) {
        type WindowWithWebkitAudio = typeof window & { webkitAudioContext?: typeof AudioContext };
        const w = window as WindowWithWebkitAudio;
        const Ctor = window.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return;
        audioCtxRef.current = new Ctor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();

      let startAt = ctx.currentTime;
      for (const [freq, durMs] of pattern) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.22, startAt + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durMs / 1000);
        osc.connect(gain).connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + durMs / 1000 + 0.03);
        startAt += durMs / 1000 + 0.05;
      }
    } catch {
      // Navegador sem suporte a Web Audio: segue só com o flash visual.
    }
  }

  function feedback(kind: FlashKind) {
    setFlash(kind);
    setTimeout(() => setFlash((f) => (f === kind ? null : f)), FLASH_MS);

    if (kind === "success") {
      beep([[880, 130]]);
      navigator.vibrate?.(120);
    } else if (kind === "duplicate") {
      beep([
        [520, 110],
        [520, 110],
      ]);
      navigator.vibrate?.([80, 60, 80]);
    } else {
      beep([[220, 240]]);
      navigator.vibrate?.(250);
    }
  }

  function pushHistory(item: Omit<HistoryItem, "id" | "time">) {
    setHistory((h) =>
      [{ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, time: new Date().toISOString() }, ...h].slice(
        0,
        MAX_HISTORY
      )
    );
  }

  // Núcleo compartilhado: usado tanto pelo QR (token) quanto pela busca manual (registrationId).
  async function submitCheckin(payload: { token: string } | { registrationId: string }) {
    const response = await fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, eventId }),
    });
    const data = await response.json().catch(() => ({}));

    if (response.ok) {
      setResult({ status: "success", name: data.name, eventName: data.eventName });
      feedback("success");
      pushHistory({ status: "success", name: data.name, detail: "Check-in confirmado" });
      loadRegistrations();
      return;
    }
    if (response.status === 409) {
      setResult({ status: "duplicate", name: data.name, checkedAt: data.alreadyCheckedInAt });
      feedback("duplicate");
      pushHistory({
        status: "duplicate",
        name: data.name,
        detail: `Já tinha feito check-in às ${new Date(data.alreadyCheckedInAt).toLocaleTimeString("pt-BR")}`,
      });
      return;
    }
    if (response.status === 401) {
      setResult({ status: "error", message: "Entre na sua conta para fazer check-in" });
      feedback("error");
      return;
    }
    setResult({ status: "error", message: data.error ?? "Erro ao validar QR code" });
    feedback("error");
    pushHistory({ status: "error", detail: data.error ?? "Erro ao validar QR code" });
  }

  // ---- Celular: câmera ao vivo ----
  async function startCamera() {
    setCameraError("");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("qr-reader");
      scannerRef.current = scanner;
      // facingMode evita listar câmeras, o que falha no iPhone
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (text: string) => handleScan(text),
        () => {} // frame sem QR na mira: ignorado de propósito
      );
      setRunning(true);
    } catch (err) {
      scannerRef.current = null;
      setRunning(false);
      setCameraError(err instanceof Error ? err.message : String(err));
    }
  }

  async function stopCamera() {
    await scannerRef.current?.stop().catch(() => {});
    scannerRef.current = null;
    setRunning(false);
  }

  // ---- Computador (ou foto no celular): ler o QR de uma imagem ----
  async function scanImage(file: File) {
    const { Html5Qrcode } = await import("html5-qrcode");
    const reader = new Html5Qrcode("qr-file-reader");
    try {
      const text = await reader.scanFile(file, false);
      await handleScan(text);
    } catch (err) {
      // Antes isso escondia o motivo real por trás de uma mensagem genérica.
      // Agora mostra a causa de verdade — essencial pra depurar em produção.
      const reason = err instanceof Error ? err.message : String(err);
      console.error("Falha ao ler QR da imagem:", err);
      setResult({
        status: "error",
        message: `Não consegui ler essa imagem (${reason}). Tente outra ou use a busca manual abaixo.`,
      });
      feedback("error");
    } finally {
      reader.clear();
    }
  }

  async function handleScan(token: string) {
    const now = nowMs();

    // Ignora silenciosamente o MESMO QR se ele ainda estiver na mira dentro
    // do cooldown — evita repetir "já utilizado" logo após um sucesso.
    if (token === lastTokenRef.current && now - lastTokenAtRef.current < SAME_TOKEN_COOLDOWN_MS) {
      return;
    }
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    lastTokenRef.current = token;
    lastTokenAtRef.current = now;

    try {
      await submitCheckin({ token });
    } catch {
      setResult({ status: "error", message: "Falha de conexão com o servidor" });
      feedback("error");
      lastTokenAtRef.current = 0;
    }

    inFlightRef.current = false;
  }

  async function handleManualCheckin(registrationId: string) {
    if (manualBusyId) return;
    setManualBusyId(registrationId);
    try {
      await submitCheckin({ registrationId });
    } catch {
      setResult({ status: "error", message: "Falha de conexão com o servidor" });
      feedback("error");
    }
    setManualBusyId(null);
  }

  const bannerStyle =
    result.status === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : result.status === "duplicate"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : result.status === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-slate-200 bg-slate-100 text-slate-600";

  const flashContent =
    flash === "success" && result.status === "success"
      ? { icon: "✅", title: result.name, subtitle: "Entrada confirmada" }
      : flash === "duplicate" && result.status === "duplicate"
      ? { icon: "⚠️", title: result.name, subtitle: "QR code já utilizado" }
      : flash === "error" && result.status === "error"
      ? { icon: "❌", title: "Não confirmado", subtitle: result.message }
      : null;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-8">
      {/* Flash de tela cheia: visível de longe, some sozinho, não trava cliques */}
      {flashContent && (
        <div
          aria-hidden
          className={`pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 px-8 text-center text-white transition-opacity duration-300 ${
            flash === "success" ? "bg-emerald-600/95" : flash === "duplicate" ? "bg-amber-500/95" : "bg-red-600/95"
          }`}
        >
          <span className="text-7xl leading-none">{flashContent.icon}</span>
          <span className="text-2xl font-semibold">{flashContent.title}</span>
          <span className="text-base text-white/90">{flashContent.subtitle}</span>
        </div>
      )}

      <Link href={`/eventos/${eventId}`} className={ghost}>
        ← Voltar ao evento
      </Link>
      <div className="mt-3 mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Scanner de check-in</h1>
        {registrations && (
          <span className="shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-100">
            {present}/{total} presentes
          </span>
        )}
      </div>

      {/* Banner persistente (além do flash): também serve de leitura pra quem usa leitor de tela */}
      <div
        role="status"
        aria-live="polite"
        className={`rounded-xl border px-4 py-4 text-center font-medium ${bannerStyle}`}
      >
        {result.status === "idle" && "Envie a imagem do QR code, ligue a câmera ou busque manualmente"}
        {result.status === "success" &&
          `✅ ${result.name} — check-in confirmado em ${result.eventName}`}
        {result.status === "duplicate" &&
          `⚠️ ${result.name} já fez check-in às ${new Date(result.checkedAt).toLocaleTimeString("pt-BR")}`}
        {result.status === "error" && `❌ ${result.message}`}
      </div>

      {/* Computador: enviar imagem */}
      <h2 className="mt-6 mb-2 text-sm font-semibold text-slate-900">
        No computador: enviar imagem do QR code
      </h2>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) scanImage(file);
        }}
        className={`block cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
          dragging ? "border-indigo-600 bg-indigo-50" : "border-slate-300 bg-white"
        }`}
      >
        <span className="font-medium text-slate-700">Clique para escolher a imagem</span>
        <br />
        <span className="text-sm text-slate-500">ou arraste o arquivo para cá</span>
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) scanImage(file);
            e.target.value = "";
          }}
        />
      </label>

      {/* Celular: câmera */}
      <h2 className="mt-6 mb-2 text-sm font-semibold text-slate-900">No celular: câmera</h2>
      <div id="qr-reader" className="w-full overflow-hidden rounded-xl" />
      <div id="qr-file-reader" className="hidden" />

      <div className="mt-3 flex flex-wrap gap-2">
        {!running ? (
          <button onClick={startCamera} className={primary}>
            Ligar câmera
          </button>
        ) : (
          <button onClick={stopCamera} className={secondary}>
            Desligar câmera
          </button>
        )}
        <label className={`${secondary} cursor-pointer`}>
          Tirar foto do QR
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) scanImage(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {cameraError && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          Não foi possível abrir a câmera: {cameraError}
        </p>
      )}

      {/* Plano B: QR ilegível, papel amassado, celular quebrado etc. */}
      <h2 className="mt-8 mb-2 text-sm font-semibold text-slate-900">
        Busca manual (se o QR não funcionar)
      </h2>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar convidado por nome ou email…"
        className={field}
      />
      {search.trim() && (
        <div className={`${card} mt-2 divide-y divide-slate-100 overflow-hidden`}>
          {searchResults.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-500">Nenhum convidado encontrado.</p>
          ) : (
            searchResults.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                  {initials(r.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{r.name}</p>
                  <p className="truncate text-xs text-slate-500">{r.email}</p>
                </div>
                {r.checkIn ? (
                  <span className="shrink-0 text-xs font-medium text-emerald-700">
                    Já entrou às {new Date(r.checkIn.checkedAt).toLocaleTimeString("pt-BR")}
                  </span>
                ) : (
                  <button
                    onClick={() => handleManualCheckin(r.id)}
                    disabled={manualBusyId === r.id}
                    className={`${secondary} shrink-0 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    {manualBusyId === r.id ? "Confirmando…" : "Confirmar entrada"}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Histórico da sessão: dá segurança pro operador de que está tudo sendo registrado */}
      {history.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-sm font-semibold text-slate-900">Últimos registros</h2>
          <ul className={`${card} divide-y divide-slate-100 overflow-hidden`}>
            {history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 p-3">
                <span
                  className={`shrink-0 text-lg ${
                    h.status === "success"
                      ? "text-emerald-600"
                      : h.status === "duplicate"
                      ? "text-amber-500"
                      : "text-red-600"
                  }`}
                >
                  {h.status === "success" ? "✅" : h.status === "duplicate" ? "⚠️" : "❌"}
                </span>
                <div className="min-w-0 flex-1">
                  {h.name && <p className="truncate text-sm font-medium text-slate-900">{h.name}</p>}
                  <p className="truncate text-xs text-slate-500">{h.detail}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">
                  {new Date(h.time).toLocaleTimeString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
