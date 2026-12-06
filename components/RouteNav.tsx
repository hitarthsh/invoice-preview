"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGE_ROUTES = [
  { href: "/", label: "Home" },
  { href: "/v1", label: "V1 (A4)" },
  { href: "/v2", label: "V2" },
  { href: "/cms", label: "CMS Editor" },
];

const PDF_ROUTES = [
  { href: "/api/invoice/pdf", label: "V1 PDF" },
  { href: "/api/invoice/pdf-v2", label: "V2 PDF" },
];

export default function RouteNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Invoice routes"
      className="print:hidden border-b border-neutral-200 bg-white/95 backdrop-blur px-4 py-2.5 text-neutral-800"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
            Routes
          </span>
          {PAGE_ROUTES.map((r) => {
            const active = pathname === r.href;
            return (
              <Link
                key={r.href}
                href={r.href}
                className={`rounded px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                  active
                    ? "bg-[#FF6B00] text-black"
                    : "border border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 hover:bg-neutral-100"
                }`}
              >
                {r.label}
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PDF_ROUTES.map((r) => (
            <a
              key={r.href}
              href={r.href}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded border border-orange-500/40 bg-orange-50 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-orange-700 transition-colors hover:bg-[#FF6B00] hover:text-black"
            >
              {r.label} ↗
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
}
