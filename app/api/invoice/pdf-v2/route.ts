import { renderInvoicePdfV2Buffer, getSampleV2InvoiceData } from "../../../../lib/pdf/invoice-pdf-v2";

// pdfkit reads its bundled .afm font files from disk at runtime, which needs
// the Node.js runtime (not Edge) — see serverExternalPackages in next.config.ts.
export const runtime = "nodejs";

export async function GET() {
  const buffer = await renderInvoicePdfV2Buffer(getSampleV2InvoiceData());

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="invoice.pdf"',
    },
  });
}
