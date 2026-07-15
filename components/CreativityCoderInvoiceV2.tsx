"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

/* ============================================================
   CREATIVITYCODER Pvt. Ltd. — Invoice V2 · Live Preview
   Converted from the self-contained HTML/CSS/JS version into a
   React/TSX client component. Same design, same data, same
   interactions (count-up total, copy-to-clipboard pay chips).
   ============================================================ */

const ITEMS = [
  { desc: "SaaS Platform Development — Phase 2", sub: "Multi-tenant core · Billing · RBAC", sac: "998314", qty: 1, rate: 185000 },
  { desc: "Lead Generation System", sub: "Funnel build + CRM automation", sac: "998365", qty: 1, rate: 65000 },
  { desc: "Technical SEO Audit & Implementation", sub: "creativitycoder.com stack", sac: "998365", qty: 1, rate: 28000 },
  { desc: "AI Workflow Automation", sub: "OpenAI pipeline · per workflow", sac: "998314", qty: 3, rate: 12000 },
];
const GST_RATE = 18;
const DUE_DAYS = 15;

const PAY_CHIPS = [
  { key: "account", label: "A/C", value: "50200012345678" },
  { key: "ifsc", label: "IFSC", value: "HDFC0001234" },
  { key: "upi", label: "UPI", value: "creativitycoder@hdfcbank" },
];

const fmtNum = (n: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
const fmtINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(n);
const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();

function amountInWords(num: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number): string => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : ""));
  const three = (n: number): string => (n >= 100 ? ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + two(n % 100) : "") : two(n));
  const int = Math.floor(num);
  if (!int) return "Zero Rupees Only";
  let w = "";
  const cr = Math.floor(int / 1e7);
  const lk = Math.floor((int / 1e5) % 100);
  const th = Math.floor((int / 1e3) % 100);
  const rs = int % 1000;
  if (cr) w += three(cr) + " Crore ";
  if (lk) w += two(lk) + " Lakh ";
  if (th) w += two(th) + " Thousand ";
  if (rs) w += three(rs);
  return w.trim() + " Rupees Only";
}

export default function CreativityCoderInvoiceV2() {
  const calc = useMemo(() => {
    const subtotal = ITEMS.reduce((s, it) => s + it.qty * it.rate, 0);
    const gstAmount = (subtotal * GST_RATE) / 100;
    const cgst = gstAmount / 2;
    const sgst = gstAmount / 2;
    const total = Math.round(subtotal + gstAmount);
    const roundOff = total - (subtotal + gstAmount);
    return { subtotal, cgst, sgst, total, roundOff };
  }, []);

  // Issued/due dates computed client-side only so server and client never disagree (avoids hydration mismatch).
  const [dates, setDates] = useState<{ issued: string; due: string } | null>(null);
  useEffect(() => {
    const now = new Date();
    setDates({
      issued: fmtDate(now),
      due: fmtDate(new Date(now.getTime() + DUE_DAYS * 86400000)),
    });
  }, []);

  // Count-up total animation — writes directly to the DOM node (like the original), bypassing re-render for smooth 60fps updates.
  const totalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = totalRef.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      el.textContent = fmtINR(calc.total);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const dur = 1400;
    const tick = (t: number) => {
      const p = Math.min((t - t0) / dur, 1);
      el.textContent = fmtINR(calc.total * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [calc.total]);

  const upiUrl = useMemo(() => {
    const params = new URLSearchParams({
      pa: "creativitycoder@hdfcbank",
      pn: "CREATIVITYCODER Pvt. Ltd.",
      am: calc.total.toFixed(2),
      cu: "INR",
      tn: "Invoice CC/2026-27/0042",
    });
    return `upi://pay?${params.toString()}`;
  }, [calc.total]);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // clipboard API unavailable (e.g. insecure context) — UI still flashes for feedback
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1600);
  };

  return (
    <div className="cc-v2">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syncopate:wght@400;700&family=Outfit:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');

        .cc-v2 {
          --void: #030303; --carbon: #0A0A0A; --smoke: #1C1C1C;
          --ember: #FF6B00; --ember-lt: #FF8A3D;
          --txt-1: #F5F5F5; --txt-2: #8A8A8A; --txt-3: #4E4E4E;

          background: var(--void);
          font-family: 'Outfit', sans-serif; color: var(--txt-1);
          min-height: 100vh; position: relative; overflow-x: hidden;
          padding: 40px 16px 60px;
        }
        .cc-v2 * { box-sizing: border-box; }
        .cc-v2 .cc-display { font-family: 'Syncopate', sans-serif; font-weight: 700; }
        .cc-v2 .cc-mono { font-family: 'JetBrains Mono', monospace; }

        .cc-v2 .orb { position: fixed; border-radius: 50%; filter: blur(110px); pointer-events: none; opacity: .13; z-index: 0; }
        .cc-v2 .orb-1 { width: 620px; height: 620px; background: radial-gradient(circle, #FF6B00, transparent 70%); top: -260px; left: -140px; }
        .cc-v2 .orb-2 { width: 420px; height: 420px; background: radial-gradient(circle, #FF8A3D, transparent 70%); bottom: -160px; right: -100px; opacity: .08; }
        .cc-v2 .grid-bg {
          position: fixed; inset: 0; pointer-events: none; z-index: 0;
          background-image: linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px);
          background-size: 52px 52px;
          -webkit-mask-image: radial-gradient(ellipse 90% 70% at 50% 0%, black 30%, transparent 100%);
          mask-image: radial-gradient(ellipse 90% 70% at 50% 0%, black 30%, transparent 100%);
        }
        .cc-v2 .noise {
          position: fixed; inset: 0; z-index: 50; pointer-events: none; opacity: .035; mix-blend-mode: overlay;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
        }

        .cc-v2 .wrap { max-width: 900px; margin: 0 auto; position: relative; z-index: 10; }

        .cc-v2 .toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 28px; }
        .cc-v2 .badge {
          display: inline-flex; align-items: center; gap: 8px; border-radius: 100px; padding: 7px 16px;
          font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .2em; text-transform: uppercase;
          color: var(--ember); border: 1px solid rgba(255,107,0,.35); background: rgba(255,107,0,.08);
        }
        .cc-v2 .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ember); animation: cc-v2-pulse 1.6s ease-in-out infinite; }
        @keyframes cc-v2-pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.4;transform:scale(1.6)} }
        .cc-v2 .btn {
          font-family: 'Syncopate', sans-serif; font-weight: 700; font-size: 11px; letter-spacing: .15em; text-transform: uppercase;
          background: linear-gradient(135deg, #FF8A3D, #FF6B00); color: #000; padding: 14px 32px; border: none; cursor: pointer;
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
          transition: transform .18s cubic-bezier(.77,0,.175,1), box-shadow .18s;
        }
        .cc-v2 .btn:hover { transform: translate(-3px,-3px); box-shadow: 6px 6px 0 rgba(255,107,0,.35); }
        .cc-v2 .btn:active { transform: translate(0,0); box-shadow: none; }

        .cc-v2 .paper {
          position: relative; overflow: hidden;
          background: linear-gradient(180deg, #0C0C0C 0%, #080808 100%);
          border: 1px solid var(--smoke);
          box-shadow: 0 0 0 1px rgba(255,107,0,.05), 0 60px 120px -30px rgba(0,0,0,.95), inset 0 1px 0 rgba(255,255,255,.04);
          clip-path: polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%);
        }
        .cc-v2 .topbar { height: 6px; width: 100%; background: linear-gradient(90deg, #FF6B00, #FF8A3D 55%, transparent); }
        .cc-v2 .watermark {
          position: absolute; right: -14px; top: 46%;
          transform: rotate(90deg) translateX(-50%); transform-origin: right top;
          font-family: 'Syncopate', sans-serif; font-weight: 700;
          font-size: clamp(60px, 9vw, 110px); letter-spacing: .08em;
          color: transparent; -webkit-text-stroke: 1px rgba(255,255,255,.045);
          pointer-events: none; user-select: none; white-space: nowrap;
        }

        .cc-v2 .section { padding: 40px; border-bottom: 1px solid var(--smoke); position: relative; }
        @media (max-width: 640px) { .cc-v2 .section { padding: 28px 20px; } }

        .cc-v2 .label {
          font-family: 'JetBrains Mono', monospace; font-size: 9px;
          letter-spacing: .28em; text-transform: uppercase; color: var(--txt-3);
        }

        .cc-v2 .header { display: flex; justify-content: space-between; gap: 40px; flex-wrap: wrap; }
        .cc-v2 .logo-row { display: flex; align-items: center; gap: 14px; }
        .cc-v2 .wordmark { font-size: 15px; letter-spacing: .18em; color: #fff; line-height: 1; white-space: nowrap; }
        .cc-v2 .wordmark .ember { color: var(--ember); }
        .cc-v2 .wordmark .pvt { font-size: 9px; letter-spacing: .22em; color: var(--ember); vertical-align: middle; }
        .cc-v2 .tagline { font-size: 10px; letter-spacing: .3em; text-transform: uppercase; color: var(--txt-2); margin-top: 6px; }
        .cc-v2 .addr { font-size: 13px; line-height: 1.7; color: var(--txt-2); margin-top: 22px; }
        .cc-v2 .tax-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
        .cc-v2 .chip-static {
          font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .08em; padding: 7px 12px;
          background: rgba(255,255,255,.028); border: 1px solid rgba(255,255,255,.07);
          backdrop-filter: blur(20px) saturate(160%);
        }
        .cc-v2 .head-right { text-align: right; }
        .cc-v2 .inv-no { font-size: clamp(20px, 3.4vw, 30px); letter-spacing: .1em; color: var(--ember); margin-top: 8px; }
        .cc-v2 .meta-grid { display: flex; gap: 28px; justify-content: flex-end; margin-top: 24px; flex-wrap: wrap; }
        .cc-v2 .meta-grid .cc-mono { font-size: 13px; margin-top: 6px; }
        @media (max-width: 640px) { .cc-v2 .head-right { text-align: left; } .cc-v2 .meta-grid { justify-content: flex-start; } }

        .cc-v2 .cards { display: grid; grid-template-columns: 2fr 1fr; gap: 20px; }
        @media (max-width: 640px) { .cc-v2 .cards { grid-template-columns: 1fr; } }
        .cc-v2 .glass {
          background: rgba(255,255,255,.028);
          backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
          border: 1px solid rgba(255,255,255,.07);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.06);
          padding: 24px;
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
        }
        .cc-v2 .glass-ember {
          border-color: rgba(255,107,0,.22);
          box-shadow: 0 8px 40px rgba(255,107,0,.06), inset 0 1px 0 rgba(255,107,0,.12);
        }
        .cc-v2 .client-name { font-size: 18px; font-weight: 600; margin-top: 12px; }
        .cc-v2 .client-info { font-size: 13px; line-height: 1.7; color: var(--txt-2); margin-top: 6px; }
        .cc-v2 .glass-ember > div + div { margin-top: 20px; }
        .cc-v2 .glass-ember .cc-mono { font-size: 13px; margin-top: 6px; }

        .cc-v2 .thead, .cc-v2 .item { display: grid; grid-template-columns: 5fr 2fr 1fr 2fr 2fr; gap: 16px; align-items: start; }
        .cc-v2 .thead { padding-bottom: 16px; border-bottom: 1px solid var(--smoke); }
        .cc-v2 .item { padding: 20px 0; border-bottom: 1px solid var(--smoke); transition: background .25s; }
        .cc-v2 .item:hover { background: rgba(255,107,0,.03); }
        .cc-v2 .item:last-child { border-bottom: none; }
        .cc-v2 .i-desc { font-size: 14px; font-weight: 500; line-height: 1.4; }
        .cc-v2 .i-num { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: var(--ember); margin-right: 12px; }
        .cc-v2 .i-sub { font-size: 12px; color: var(--txt-3); margin-top: 4px; margin-left: 28px; }
        .cc-v2 .i-mono { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--txt-2); }
        .cc-v2 .t-right { text-align: right; }
        .cc-v2 .i-amt { font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 500; text-align: right; }
        @media (max-width: 640px) {
          .cc-v2 .thead { display: none; }
          .cc-v2 .item { grid-template-columns: 1fr 1fr; }
          .cc-v2 .item > .i-cell-desc { grid-column: 1 / -1; }
        }

        .cc-v2 .totals { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
        @media (max-width: 640px) { .cc-v2 .totals { grid-template-columns: 1fr; } .cc-v2 .t-left { order: 2; } .cc-v2 .t-right-col { order: 1; } }
        .cc-v2 .words { font-size: 13px; font-style: italic; line-height: 1.7; color: var(--txt-2); margin-top: 10px; }
        .cc-v2 .notes { font-size: 13px; line-height: 1.7; color: var(--txt-2); margin-top: 10px; }
        .cc-v2 .t-left > div + div { margin-top: 28px; }
        .cc-v2 .sumrow { display: flex; justify-content: space-between; font-family: 'JetBrains Mono', monospace; font-size: 13px; margin-bottom: 14px; }
        .cc-v2 .sumrow span:first-child { color: var(--txt-2); }
        .cc-v2 .total-block {
          margin-top: 28px; padding: 26px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px;
          background: linear-gradient(135deg, #FF8A3D 0%, #FF6B00 60%); color: #000;
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
        }
        .cc-v2 .total-block .cc-display { font-size: 10px; letter-spacing: .25em; opacity: .7; }
        .cc-v2 .total-block .sub { font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .08em; opacity: .6; margin-top: 4px; }
        .cc-v2 .total-amt { font-family: 'JetBrains Mono', monospace; font-size: clamp(26px, 4vw, 38px); font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }

        .cc-v2 .footer { display: grid; grid-template-columns: 1.3fr 1fr 1fr; gap: 40px; padding: 40px; }
        @media (max-width: 640px) { .cc-v2 .footer { grid-template-columns: 1fr; padding: 28px 20px; } }
        .cc-v2 .paychips { margin-top: 16px; max-width: 380px; display: flex; flex-direction: column; gap: 10px; }
        .cc-v2 .qr-col { display: flex; flex-direction: column; align-items: flex-start; }
        @media (max-width: 640px) { .cc-v2 .qr-col { align-items: flex-start; margin-top: 12px; } }
        .cc-v2 .qr-tile {
          margin-top: 16px; background: #fff; padding: 10px; line-height: 0;
          clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%);
        }
        .cc-v2 .qr-caption { font-size: 11px; color: var(--txt-2); margin-top: 12px; line-height: 1.6; }
        .cc-v2 .qr-caption .apps { color: var(--txt-3); }
        .cc-v2 .copychip {
          display: flex; justify-content: space-between; gap: 16px; width: 100%;
          font-family: 'JetBrains Mono', monospace; font-size: 12px; text-align: left; padding: 11px 14px; cursor: pointer;
          background: rgba(255,255,255,.025); border: 1px solid var(--smoke); color: var(--txt-1);
          transition: border-color .25s, background .25s;
        }
        .cc-v2 .copychip:hover { border-color: rgba(255,107,0,.4); background: rgba(255,107,0,.04); }
        .cc-v2 .copychip .k { color: var(--txt-3); }
        .cc-v2 .copychip .v.copied { color: var(--ember); }
        .cc-v2 .sign { display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-end; }
        @media (max-width: 640px) { .cc-v2 .sign { align-items: flex-start; margin-top: 12px; } }
        .cc-v2 .sign .label { margin-bottom: 48px; }
        .cc-v2 .sign .cc-mono { font-size: 12px; color: var(--txt-2); }

        .cc-v2 .strip {
          border-top: 1px solid var(--smoke);
          font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .3em; text-transform: uppercase;
          text-align: center; padding: 24px; color: var(--txt-3);
        }

        @media (prefers-reduced-motion: no-preference) {
          .cc-v2 .reveal { opacity: 0; transform: translateY(24px); animation: cc-v2-in .7s cubic-bezier(.16,1,.3,1) forwards; }
          .cc-v2 .d1 { animation-delay: .05s } .cc-v2 .d2 { animation-delay: .15s } .cc-v2 .d3 { animation-delay: .25s }
          .cc-v2 .d4 { animation-delay: .35s } .cc-v2 .d5 { animation-delay: .45s } .cc-v2 .d6 { animation-delay: .55s }
          @keyframes cc-v2-in { to { opacity: 1; transform: translateY(0); } }
        }
      `}</style>

      <div className="grid-bg" />
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="noise" />

      <div className="wrap">
        {/* Toolbar */}
        <div className="toolbar reveal d1">
          <div className="badge">
            <span className="dot" />DUE&nbsp;&middot;&nbsp;<span>{fmtINR(calc.total)}</span>
          </div>
          <button className="btn" onClick={() => window.print()}>
            Print / PDF ↓
          </button>
        </div>

        {/* Paper */}
        <div className="paper reveal d2">
          <div className="topbar" />
          <div className="watermark">INVOICE</div>

          {/* Header */}
          <div className="section header">
            <div>
              <div className="logo-row">
                <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
                  <defs>
                    <linearGradient id="eg" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#FF8A3D" />
                      <stop offset="100%" stopColor="#FF6B00" />
                    </linearGradient>
                  </defs>
                  <rect width="48" height="48" rx="6" fill="url(#eg)" />
                  <text x="24" y="31" textAnchor="middle" fontFamily="'Syncopate', sans-serif" fontWeight={700} fontSize={20} fill="#000">
                    C
                  </text>
                  <rect x="5" y="39" width="38" height="3" fill="#000" opacity={0.22} />
                </svg>
                <div>
                  <div className="cc-display wordmark">
                    CREATIVITY<span className="ember">CODER</span> <span className="pvt">PVT. LTD.</span>
                  </div>
                  <div className="cc-mono tagline">Revenue Systems Studio</div>
                </div>
              </div>
              <div className="addr">
                Ahmedabad, Gujarat, India — 380009
                <br />
                info@creativitycoder.com &middot; +91 84888 20605
              </div>
              <div className="tax-chips">
                <span className="chip-static">GSTIN 24ABCDE1234F1Z5</span>
                <span className="chip-static">PAN ABCDE1234F</span>
              </div>
            </div>
            <div className="head-right">
              <div className="label">Tax Invoice</div>
              <div className="cc-display inv-no">CC/2026-27/0042</div>
              <div className="meta-grid">
                <div>
                  <div className="label">Issued</div>
                  <div className="cc-mono">{dates?.issued ?? ""}</div>
                </div>
                <div>
                  <div className="label">Due</div>
                  <div className="cc-mono" style={{ color: "var(--ember)" }}>
                    {dates?.due ?? ""}
                  </div>
                </div>
                <div>
                  <div className="label">Ref</div>
                  <div className="cc-mono">PO-ACME-1187</div>
                </div>
              </div>
            </div>
          </div>

          {/* Billed To */}
          <div className="section cards reveal d3">
            <div className="glass">
              <div className="label">Billed To</div>
              <div className="client-name">Acme Ventures Pvt. Ltd.</div>
              <div className="client-info">
                Attn: Rahul Mehta
                <br />
                802, Titanium City Center, Ahmedabad, Gujarat — 380015
                <br />
                accounts@acmeventures.in
              </div>
              <div className="cc-mono client-info" style={{ marginTop: 12 }}>
                GSTIN 24XYZAB5678K1Z2
              </div>
            </div>
            <div className="glass glass-ember">
              <div>
                <div className="label">Place of Supply</div>
                <div className="cc-mono">Gujarat (24)</div>
              </div>
              <div>
                <div className="label">Tax Type</div>
                <div className="cc-mono" style={{ color: "var(--ember)" }}>
                  CGST + SGST @ 18%
                </div>
              </div>
              <div>
                <div className="label">Terms</div>
                <div className="cc-mono">NET 15</div>
              </div>
            </div>
          </div>

          {/* Line items */}
          <div className="section reveal d4">
            <div className="thead">
              <div className="label">Description</div>
              <div className="label">SAC</div>
              <div className="label t-right">Qty</div>
              <div className="label t-right">Rate</div>
              <div className="label t-right">Amount</div>
            </div>
            <div>
              {ITEMS.map((it, i) => (
                <div className="item" key={it.desc}>
                  <div className="i-cell-desc">
                    <div className="i-desc">
                      <span className="i-num">{String(i + 1).padStart(2, "0")}</span>
                      {it.desc}
                    </div>
                    <div className="i-sub">{it.sub}</div>
                  </div>
                  <div className="i-mono">{it.sac}</div>
                  <div className="i-mono t-right">{it.qty}</div>
                  <div className="i-mono t-right">{fmtNum(it.rate)}</div>
                  <div className="i-amt">{fmtNum(it.qty * it.rate)}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          <div className="section totals reveal d5">
            <div className="t-left">
              <div>
                <div className="label">Amount in Words</div>
                <div className="words">{amountInWords(calc.total)}</div>
              </div>
              <div>
                <div className="label">Notes</div>
                <div className="notes">
                  Payment due within 15 days. 50% advance adjusted. Source code handover on full settlement.
                </div>
              </div>
            </div>
            <div className="t-right-col">
              <div className="sumrow">
                <span>Taxable Value</span>
                <span>{fmtNum(calc.subtotal)}</span>
              </div>
              <div className="sumrow">
                <span>CGST @ 9%</span>
                <span>{fmtNum(calc.cgst)}</span>
              </div>
              <div className="sumrow">
                <span>SGST @ 9%</span>
                <span>{fmtNum(calc.sgst)}</span>
              </div>
              <div className="sumrow">
                <span>Round Off</span>
                <span>
                  {calc.roundOff >= 0 ? "+" : ""}
                  {fmtNum(calc.roundOff)}
                </span>
              </div>
              <div className="total-block">
                <div>
                  <div className="cc-display">TOTAL DUE</div>
                  <div className="sub">INCL. GST 18%</div>
                </div>
                <div className="total-amt" ref={totalRef}>
                  ₹0.00
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="footer reveal d6">
            <div>
              <div className="label">Pay To — HDFC Bank, CG Road, Navrangpura, Ahmedabad</div>
              <div className="paychips">
                {PAY_CHIPS.map((c) => (
                  <button key={c.key} className="copychip" onClick={() => copy(c.key, c.value)}>
                    <span className="k">{c.label}</span>
                    <span className={`v${copiedKey === c.key ? " copied" : ""}`}>
                      {copiedKey === c.key ? "COPIED ✓" : c.value}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="qr-col">
              <div className="label">Scan &amp; Pay</div>
              <div
                className="qr-tile"
                aria-label={`UPI QR code to pay ${fmtINR(calc.total)} to creativitycoder@hdfcbank`}
              >
                <QRCodeSVG value={upiUrl} size={116} level="M" bgColor="#FFFFFF" fgColor="#000000" />
              </div>
              <div className="qr-caption cc-mono">
                {fmtINR(calc.total)} &middot; prefilled
                <br />
                <span className="apps">GPay &middot; PhonePe &middot; Paytm &middot; BHIM</span>
              </div>
            </div>
            <div className="sign">
              <div className="label">For CREATIVITYCODER Pvt. Ltd.</div>
              <div className="cc-mono">Authorised Signatory</div>
            </div>
          </div>

          <div className="strip">creativitycoder.com — We build systems, not just websites.</div>
        </div>
      </div>
    </div>
  );
}
