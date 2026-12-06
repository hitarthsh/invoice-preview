import Link from "next/link";
import CreativityCoderInvoiceSimple from "../../components/CreativityCoderInvoiceSimple";

export default function V1Page() {
  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      <div className="max-w-[210mm] mx-auto pt-4 px-4 flex justify-end gap-3 no-print">
        <Link
          href="/cms"
          className="mono text-[11px] tracking-widest uppercase border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 px-5 py-2.5 transition-colors"
        >
          Edit in CMS
        </Link>
        <a
          href="/api/invoice/pdf"
          className="mono text-[11px] tracking-widest uppercase border border-orange-600 text-orange-600 hover:bg-orange-600 hover:text-white px-6 py-2.5 transition-colors"
        >
          Download PDF (PDFKit)
        </a>
      </div>
      <CreativityCoderInvoiceSimple />
    </div>
  );
}
