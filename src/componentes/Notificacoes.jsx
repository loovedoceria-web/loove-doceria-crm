import { useState, useEffect, useRef } from "react";
import { Banknote, Loader2, Check, Bell } from "lucide-react";
import { brl, formatPhone } from "../utils/formatacao";



// ─── AVISOS DE PAGAMENTO ("Já paguei" no extrato do QR) ─────────────────────────
// Faixa de alerta: o Pix automático (Mercado Pago) falhou e os clientes estão caindo no Pix antigo
export function motivoPix(raw = "") {
  const r = String(raw);
  if (/MP_ACCESS_TOKEN/.test(r)) return "o token do Mercado Pago não está configurado no Supabase";
  if (/ 401|unauthorized|invalid_token/i.test(r)) return "o token do Mercado Pago está inválido ou vencido (troque o MP_ACCESS_TOKEN no Supabase)";
  if (/ 402|processing_error|failed/i.test(r)) return "o Mercado Pago recusou gerar o Pix (confira se a conta está ativa e com chave Pix cadastrada)";
  if (/ 403/.test(r)) return "a conta do Mercado Pago bloqueou o acesso (confira a conta e as credenciais de produção)";
  return "o Mercado Pago não respondeu";
}

export function PixAlerta({ cobrancas }) {
  if (!cobrancas || cobrancas.length === 0) return null;
  const ultima = cobrancas[0];
  if (ultima.status !== "erro") return null; // a tentativa mais recente funcionou: tudo certo
  const falhas = cobrancas.filter((c) => c.status === "erro").length;
  return (
    <div style={{ background: "#fdecec", border: "1.5px solid #e5a3a3", color: "#8a2323", borderRadius: 14, padding: "12px 16px", marginBottom: 16, fontSize: 14, lineHeight: 1.45 }}>
      <b>⚠️ Pix automático com problema.</b> Falhou {falhas} {falhas === 1 ? "vez" : "vezes"} nas últimas 24h ({new Date(ultima.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} foi a última). Motivo provável: {motivoPix(ultima.raw_status)}.
      <div style={{ marginTop: 4 }}>Enquanto isso, os clientes estão pagando pelo <b>Pix antigo (conta da Stone)</b>: confira os avisos de "Já paguei" no banco. Esta faixa some sozinha quando o Pix automático voltar a funcionar.</div>
    </div>
  );
}

// Sino de notificações: só aparece quem pagou a continha pelo QR (Pix confirmado automaticamente).
export function SinoPagamentos({ itens, onLer, onAbrirClientes }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  const naoLidas = itens.filter((x) => !x.read);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => { if (ref.current && !ref.current.contains(e.target)) setAberto(false); };
    const esc = (e) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("touchstart", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("touchstart", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  function quando(iso) {
    const d = new Date(iso);
    const min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    const hoje = new Date();
    const ontem = new Date(); ontem.setDate(hoje.getDate() - 1);
    const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === hoje.toDateString()) return `hoje às ${hora}`;
    if (d.toDateString() === ontem.toDateString()) return `ontem às ${hora}`;
    return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hora}`;
  }

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        onClick={() => setAberto((v) => !v)}
        aria-label={naoLidas.length ? `${naoLidas.length} pagamento(s) novo(s)` : "Notificações de pagamento"}
        title="Pagamentos de continha pelo QR"
        className={naoLidas.length ? "sino-btn sino-tem" : "sino-btn"}
        style={{ position: "relative", background: naoLidas.length ? "var(--brand)" : "var(--brand-soft)", color: naoLidas.length ? "#fff" : "var(--brand)", border: "none", borderRadius: 12, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: naoLidas.length ? "0 6px 16px -6px rgba(201,92,112,0.7)" : "none" }}
      >
        <Bell size={19} />
        {naoLidas.length > 0 && (
          <span style={{ position: "absolute", top: -5, right: -5, minWidth: 19, height: 19, padding: "0 5px", borderRadius: 10, background: "var(--ok)", color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #fff", boxSizing: "border-box" }}>
            {naoLidas.length > 9 ? "9+" : naoLidas.length}
          </span>
        )}
      </button>

      {aberto && (
        <div className="sino-painel" style={{ position: "absolute", top: 48, right: 0, width: 350, maxWidth: "calc(100vw - 24px)", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 18, boxShadow: "var(--shadow-md)", zIndex: 300, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "14px 16px 10px", borderBottom: "1px solid var(--line-soft)" }}>
            <div>
              <div style={{ fontWeight: 800, color: "var(--ink)", fontSize: 15 }}>Pagamentos pelo QR</div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>Continhas pagas no Pix, com baixa automática</div>
            </div>
            {naoLidas.length > 0 && (
              <button onClick={() => onLer(naoLidas.map((x) => x.id))} style={{ border: "none", background: "transparent", color: "var(--brand)", fontSize: 12.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
                Marcar todas
              </button>
            )}
          </div>
          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            {itens.length === 0 ? (
              <div style={{ padding: "28px 18px", textAlign: "center", color: "var(--muted)", fontSize: 13.5 }}>
                Nenhum pagamento ainda. Quando alguém pagar a continha pelo QR, aparece aqui na hora.
              </div>
            ) : (
              itens.map((n) => (
                <button
                  key={n.id}
                  onClick={() => { if (!n.read) onLer([n.id]); }}
                  style={{ display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", border: "none", borderBottom: "1px solid var(--line-soft)", background: n.read ? "transparent" : "var(--brand-soft)", padding: "12px 16px", cursor: n.read ? "default" : "pointer", font: "inherit" }}
                >
                  <div style={{ width: 36, height: 36, borderRadius: 12, background: "#e6f5ef", color: "var(--ok)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Banknote size={18} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, color: "var(--ink)", lineHeight: 1.35 }}>
                      <b>{n.customer_name || "Cliente"}</b> pagou <b style={{ color: "var(--ok)" }}>{brl(n.amount)}</b>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                      {quando(n.paid_at)} · {(n.sale_ids || []).length} compra(s) · Pix confirmado
                    </div>
                  </div>
                  {!n.read && <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--brand)", marginTop: 6, flexShrink: 0 }} />}
                </button>
              ))
            )}
          </div>
          <button onClick={() => { setAberto(false); onAbrirClientes(); }} style={{ width: "100%", border: "none", background: "transparent", color: "var(--brand)", fontWeight: 700, fontSize: 13, padding: "11px 0", cursor: "pointer" }}>
            Ver Clientes & QR
          </button>
        </div>
      )}
    </div>
  );
}

export function AvisosPagamento({ avisos, onResolver }) {
  const [ocupado, setOcupado] = useState(null);
  if (!avisos.length) return null;

  async function resolver(a, caiu) {
    setOcupado(a.id);
    await onResolver(a, caiu);
    setOcupado(null);
  }

  return (
    <div style={{ background: "var(--gold-soft)", border: "1.5px solid #efd9a8", borderRadius: 18, padding: "14px 16px", marginBottom: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800, color: "var(--ink)", fontSize: 15 }}>
        <Banknote size={18} style={{ color: "var(--gold)" }} />
        {avisos.length === 1 ? "1 Pix para conferir no banco" : `${avisos.length} Pix para conferir no banco`}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--ink-2)", margin: "2px 0 12px" }}>
        Confira no banco se o Pix caiu. Ao confirmar, as compras da pessoa são marcadas como pagas.
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {avisos.map((a) => {
          const d = new Date(a.created_at);
          return (
            <div key={a.id} style={{ background: "var(--surface)", borderRadius: 14, padding: "12px 14px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontWeight: 700, color: "var(--ink)" }}>
                  {a.customer_name} <span style={{ color: "var(--gold)", fontWeight: 800 }}>· {brl(a.amount)}</span>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  {a.origem === "compra" ? "Pagou no Pix na hora da compra" : "Avisou que pagou pelo extrato"} · {d.toLocaleDateString("pt-BR")} às {d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {(a.sale_ids || []).length} compra(s) · {formatPhone(a.customer_phone)}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  disabled={ocupado === a.id}
                  onClick={() => resolver(a, false)}
                  title="Não achei esse Pix no banco: as compras voltam para em aberto"
                  style={{ border: "1px solid var(--line)", background: "#fff", color: "var(--muted)", borderRadius: 10, padding: "8px 12px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                >
                  Não caiu
                </button>
                <button
                  disabled={ocupado === a.id}
                  onClick={() => resolver(a, true)}
                  style={{ border: "none", background: "var(--ok)", color: "#fff", borderRadius: 10, padding: "8px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
                >
                  {ocupado === a.id ? <Loader2 size={15} className="spin" /> : <Check size={15} />} Caiu, confirmar
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
