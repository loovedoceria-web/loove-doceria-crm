// Mercado Pago (API de Orders) + baixa no banco da Loove.
import { createClient } from "npm:@supabase/supabase-js@2";

export const MP_API = "https://api.mercadopago.com/v1/orders";

export const db = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

function token() {
  const t = Deno.env.get("MP_ACCESS_TOKEN");
  if (!t) throw new Error("MP_ACCESS_TOKEN não configurado");
  return t;
}

export async function mpCriarPix(chargeId: string, valor: number, phone: string) {
  const amount = valor.toFixed(2);
  const res = await fetch(MP_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": chargeId,
    },
    body: JSON.stringify({
      type: "online",
      processing_mode: "automatic",
      external_reference: chargeId,
      total_amount: amount,
      description: "Loove Doceria",
      payer: { email: `cliente${phone}@loovedoceria.com.br` },
      transactions: {
        payments: [{ amount, payment_method: { id: "pix", type: "bank_transfer" }, expiration_time: "P1D" }],
      },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mercado Pago ${res.status}: ${JSON.stringify(body).slice(0, 600)}`);
  return body;
}

export async function mpBuscarOrder(orderId: string) {
  const res = await fetch(`${MP_API}/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mercado Pago ${res.status}: ${JSON.stringify(body).slice(0, 600)}`);
  return body;
}

export function pixDaOrder(order: any) {
  const pm = order?.transactions?.payments?.[0]?.payment_method ?? {};
  return { qr_code: pm.qr_code ?? null, qr_base64: pm.qr_code_base64 ?? null };
}

// Lê a order no Mercado Pago e atualiza a cobrança. Devolve o status final.
export async function sincronizarOrder(orderId: string) {
  const sb = db();
  const order = await mpBuscarOrder(orderId);
  const { data: ch } = await sb.from("pix_charges").select("*").eq("mp_order_id", orderId).maybeSingle();
  if (!ch) return { status: "desconhecida" };
  if (ch.status === "pago") return { status: "pago", charge_id: ch.id };

  const raw = `${order.status}/${order.status_detail}`;
  if (order.status === "processed") {
    const pago = Number(order.total_paid_amount ?? order.transactions?.payments?.[0]?.paid_amount ?? order.total_amount);
    const { data, error } = await sb.rpc("pix_marcar_pago", {
      p_charge_id: ch.id, p_order_id: orderId, p_valor_pago: pago, p_raw: raw,
    });
    if (error) throw error;
    return { status: data?.ok ? "pago" : "pendente", charge_id: ch.id, detalhe: data };
  }
  if (["canceled", "expired", "failed", "refunded"].includes(order.status) || order.status_detail === "expired") {
    await sb.from("pix_charges").update({ status: "expirado", raw_status: raw }).eq("id", ch.id).eq("status", "pendente");
    return { status: "expirado", charge_id: ch.id };
  }
  await sb.from("pix_charges").update({ raw_status: raw }).eq("id", ch.id);
  return { status: "pendente", charge_id: ch.id };
}

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
