import Link from "next/link";

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2 font-semibold tracking-tight text-slate-900 ${className}`}
    >
      <span className="grid h-8 w-8 shrink-0 grid-cols-2 grid-rows-2 gap-0.5 rounded-lg bg-indigo-600 p-1.5">
        <span className="rounded-[2px] bg-white" />
        <span className="rounded-[2px] bg-white/40" />
        <span className="rounded-[2px] bg-white/40" />
        <span className="rounded-[2px] bg-white" />
      </span>
      <span>
        QR Check-in
      </span>
    </Link>
  );
}
