import { pill } from "../ui";

const STACK = ["Next.js", "TypeScript", "Prisma", "PostgreSQL", "JWT", "HMAC-SHA256"];

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500">
          © {new Date().getFullYear()} QR Check-in. Cada QR code é assinado no servidor e vale só uma vez.
        </p>
        <div className="flex flex-wrap gap-2">
          {STACK.map((t) => (
            <span key={t} className={pill}>
              {t}
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}
