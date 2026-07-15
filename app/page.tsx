import CreativityCoderInvoiceV2 from "../components/CreativityCoderInvoiceV2";

export default function Home() {
  return (
    <>
      <div className="max-w-3xl mx-auto pt-4 px-4 flex justify-end">
        <a
          href="/api/invoice/pdf-v2"
          className="mono text-[11px] tracking-widest uppercase border border-orange-600 text-orange-500 hover:bg-orange-600 hover:text-black px-6 py-2.5 transition-colors"
        >
          Download PDF (PDFKit)
        </a>
      </div>
      <CreativityCoderInvoiceV2 />
    </>
  );
}
