"use client";
import { useMemo } from "react";
import { Download, Printer } from "lucide-react";
import { inviteMatrix } from "@/lib/qr";
import { useT } from "@/lib/ui";

/** The QR payload is the invitation ID itself — the same value the owner app encodes and the gate app verifies. */
export function InviteQr({ id, size = 196 }: { id: string; size?: number }) {
  const m = useMemo(() => inviteMatrix(id), [id]);
  const n = m.length, q = 4, total = n + q * 2;
  const path = m.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + q} ${y + q}h1v1h-1z`] : []))).join("");
  return (
    <svg viewBox={`0 0 ${total} ${total}`} width={size} height={size} role="img" aria-label="QR" shapeRendering="crispEdges">
      <rect width={total} height={total} fill="#fff" /><path d={path} fill="#000" />
    </svg>
  );
}

function toCanvas(id: string, scale = 12) {
  const m = inviteMatrix(id), q = 4, total = (m.length + q * 2) * scale;
  const c = document.createElement("canvas"); c.width = c.height = total;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, total, total); g.fillStyle = "#000";
  m.forEach((row, y) => row.forEach((on, x) => on && g.fillRect((x + q) * scale, (y + q) * scale, scale, scale)));
  return c;
}

export function QrActions({ id, guest, owner, validTo }: { id: string; guest: string; owner: string; validTo: string }) {
  const { t, ar } = useT();
  const download = () => {
    const a = document.createElement("a");
    a.href = toCanvas(id).toDataURL("image/png");
    a.download = `cyrene-invitation-${guest.replace(/[^\p{L}\p{N}]+/gu, "-")}.png`;
    a.click();
  };
  const print = () => {
    const w = window.open("", "_blank", "width=480,height=640");
    if (!w) return;
    const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
    w.document.write(`<!doctype html><html dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>CYRENE</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:32px;color:#0E1B2E}h1{font-size:18px;letter-spacing:.2em;margin:0 0 4px}p{margin:4px 0}img{width:260px;height:260px;margin:18px auto;display:block}</style></head><body><h1>CYRENE RESIDENCE</h1><p>${esc(t("دعوة دخول", "Entry invitation"))}</p><img src="${toCanvas(id).toDataURL("image/png")}" alt=""><p><b>${esc(guest)}</b></p><p>${esc(t("بدعوة من ", "Invited by "))}${esc(owner)}</p><p>${esc(t("صالحة حتى ", "Valid until "))}${esc(validTo)}</p><script>onload=()=>{print();}</script></body></html>`);
    w.document.close();
  };
  return (
    <div className="flex gap-2">
      <button className="btn btn-sm" onClick={download}><Download aria-hidden />{t("تنزيل الصورة", "Download image")}</button>
      <button className="btn btn-sm" onClick={print}><Printer aria-hidden />{t("طباعة", "Print")}</button>
    </div>
  );
}
