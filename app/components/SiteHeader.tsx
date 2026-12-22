import Link from "next/link";
import Logo from "./Logo";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-3.5">
        <Logo />
        <Link
          href="/#como-funciona"
          className="hidden text-sm font-medium text-slate-500 transition hover:text-indigo-700 sm:block"
        >
          Como funciona
        </Link>
      </div>
    </header>
  );
}
