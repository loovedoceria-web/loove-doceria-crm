// Aviso do Mercado Pago (Webhook "Order"). A confirmação vem sempre de uma consulta
// direta ao Mercado Pago com o nosso token, então um aviso falso não marca nada como pago.
import { json, sincronizarOrder } from "./mp.ts";

Deno.serve(async (req) => {
  const url = new URL(req.url);
  let body: any = {};
  try { body = await req.json(); } catch { /* aviso sem corpo */ }
  const id = String(body?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  const tipo = String(body?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  if (!id || (tipo && tipo !== "order")) return json({ ok: true, ignorado: true });
  try {
    const r = await sincronizarOrder(id);
    return json({ ok: true, ...r });
  } catch (e) {
    console.error("webhook", id, e);
    return json({ ok: false }, 500); // o Mercado Pago tenta de novo depois
  }
});
