// POST { acao: "criar", customer_id, phone, sale_ids, valor }  -> Pix copia e cola + QR
// POST { acao: "consultar", charge_id, customer_id, phone }    -> status (e dá baixa se pago)
import { cors, db, json, mpCriarPix, pixDaOrder, sincronizarOrder } from "./mp.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, erro: "metodo" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ ok: false, erro: "json" }, 400); }
  const sb = db();
  try {
    if (b.acao === "criar") {
      const { data: prep, error } = await sb.rpc("pix_preparar_cobranca", {
        p_customer_id: b.customer_id, p_phone: String(b.phone ?? ""), p_sale_ids: b.sale_ids, p_valor: b.valor,
      });
      if (error) throw error;
      if (!prep?.ok) return json(prep);
      // origem: "compra" (Pagar agora) ou "extrato" (pagando a continha) — só a continha vira notificação no CRM
      if (b.origem === "compra" || b.origem === "extrato") {
        await sb.from("pix_charges").update({ origem: b.origem }).eq("id", prep.charge_id).eq("status", "pendente");
      }
      if (prep.reaproveitada) {
        return json({ ok: true, charge_id: prep.charge_id, valor: prep.amount, qr_code: prep.qr_code, qr_base64: prep.qr_base64 });
      }
      try {
        const order = await mpCriarPix(prep.charge_id, Number(prep.amount), String(prep.phone));
        const pix = pixDaOrder(order);
        if (!pix.qr_code) throw new Error("Mercado Pago não devolveu o código Pix: " + JSON.stringify(order).slice(0, 400));
        await sb.from("pix_charges").update({
          mp_order_id: order.id, qr_code: pix.qr_code, qr_base64: pix.qr_base64, raw_status: `${order.status}/${order.status_detail}`,
        }).eq("id", prep.charge_id);
        return json({ ok: true, charge_id: prep.charge_id, valor: prep.amount, ...pix });
      } catch (e) {
        await sb.from("pix_charges").update({ status: "erro", raw_status: String(e).slice(0, 500) }).eq("id", prep.charge_id);
        throw e;
      }
    }
    if (b.acao === "consultar") {
      const { data: v, error } = await sb.rpc("pix_ver_cobranca", {
        p_charge_id: b.charge_id, p_customer_id: b.customer_id, p_phone: String(b.phone ?? ""),
      });
      if (error) throw error;
      if (!v?.ok) return json(v);
      if (v.status !== "pendente" || !v.mp_order_id) return json({ ok: true, status: v.status });
      const r = await sincronizarOrder(v.mp_order_id);
      return json({ ok: true, status: r.status });
    }
    return json({ ok: false, erro: "acao" }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, erro: "pix_indisponivel", detalhe: String(e).slice(0, 300) }, 200);
  }
});
