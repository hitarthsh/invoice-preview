import { renderInvoicePdfBuffer, getSampleInvoiceData, type InvoiceData } from "../../../../lib/pdf/invoice-pdf";

// pdfkit reads its bundled .afm font files from disk at runtime, which needs
// the Node.js runtime (not Edge) — see serverExternalPackages in next.config.ts.
export const runtime = "nodejs";

export async function GET() {
  const buffer = await renderInvoicePdfBuffer(getSampleInvoiceData());

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="invoice.pdf"',
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as InvoiceData;
    if (!body?.seller || !body?.client || !body?.meta || !Array.isArray(body?.items)) {
      return Response.json({ error: "Invalid invoice payload" }, { status: 400 });
    }
    const buffer = await renderInvoicePdfBuffer(body);
    const filename = `${body.meta.series}-${body.meta.fy}-${String(body.meta.seq).padStart(4, "0")}.pdf`;
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to generate PDF" },
      { status: 500 }
    );
  }
}
