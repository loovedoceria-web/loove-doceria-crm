import { useState, useEffect, useMemo, useRef } from "react";
import { PIX_TIPOS, buildPixPayload, validatePixConfig, normalizePixKey } from "../pix";
import {
  Banknote,
  Search,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Loader2,
  QrCode,
  MessageCircle,
  Link2,
  Unlink,
  Trash2,
} from "lucide-react";
import QRCode from "qrcode";
import { supabase } from "../supabaseClient";
import { brl, formatDatePt, formatPhone } from "../utils/formatacao";
import { addDaysISO, getCycleForDate, todayISO } from "../utils/datas";
import { personKey, splitPersonProduct } from "../utils/vendas";
import { inputStyle, primaryBtnStyle } from "../componentes/estilos";
import {
  Acoes, EmptyState,
  FieldLabel,
  Modal,
  Panel,
  QrBadge,
  SectionTitleWithBack,
  StatPill,
  ToggleButton,
} from "../componentes/ui";


// ─── MÓDULO: CLIENTES & QR CODE ───────────────────────────────────────────────
export const PUBLIC_SITE_URL = "https://loove-doceria-crm.vercel.app";

export function Clientes({ customers, avisosPix = [], sales, cycleStartDay, onSave, onDelete, requestDelete, onBulkUpdate, setView }) {
  const [search, setSearch] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [editing, setEditing] = useState(null); // null fechado | {} novo | cliente
  const [form, setForm] = useState({ full_name: "", phone: "", sector: "", active: true });
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [pixOpen, setPixOpen] = useState(false);
  const [pixCfg, setPixCfg] = useState(null); // config salva no banco
  const [pixForm, setPixForm] = useState({ tipo: "celular", chave: "", nome: "Loove Doceria", cidade: "" });
  const [pixSaving, setPixSaving] = useState(false);
  const [aba, setAba] = useState("clientes"); // clientes | vendas
  const [vinculando, setVinculando] = useState(null); // cliente aberto no "Vincular vendas"

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "pix")
      .maybeSingle()
      .then(({ data }) => {
        if (data && data.value && data.value.chave) {
          setPixCfg(data.value);
          setPixForm({ ...data.value });
        }
      });
  }, []);

  async function salvarPix() {
    const erroPix = validatePixConfig(pixForm);
    if (erroPix) {
      alert(erroPix);
      return;
    }
    const value = {
      tipo: pixForm.tipo,
      chave: normalizePixKey(pixForm.tipo, pixForm.chave),
      nome: pixForm.nome.trim(),
      cidade: pixForm.cidade.trim(),
    };
    setPixSaving(true);
    const { error } = await supabase.from("app_settings").upsert({ key: "pix", value, updated_at: new Date().toISOString() });
    setPixSaving(false);
    if (error) {
      alert("Não foi possível salvar o Pix. Tente de novo.");
      return;
    }
    setPixCfg(value);
    setPixForm(value);
    setPixOpen(false);
  }

  // Endereço público (sem a proteção de login da Vercel), para funcionar no celular de qualquer pessoa
  const pedidoUrl = `${PUBLIC_SITE_URL}/pedido`;
  const currentCycle = getCycleForDate(todayISO(), cycleStartDay);

  useEffect(() => {
    if (!qrOpen || qrDataUrl) return;
    QRCode.toDataURL(pedidoUrl, { width: 900, margin: 1, color: { dark: "#3b2a2e", light: "#ffffff" } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [qrOpen, qrDataUrl, pedidoUrl]);

  const resumo = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      if (!s.customer_id) return;
      const r = (map[s.customer_id] = map[s.customer_id] || { aberto: 0, abertoItens: [], ciclo: 0, ultima: null, qr: 0 });
      if (s.status !== "Pago") {
        r.aberto += Number(s.total);
        r.abertoItens.push(s);
      }
      if (s.date && getCycleForDate(s.date, cycleStartDay) === currentCycle) r.ciclo += Number(s.total);
      if (!r.ultima || s.date > r.ultima) r.ultima = s.date;
      if (s.source === "qr") r.qr += 1;
    });
    return map;
  }, [sales, cycleStartDay, currentCycle]);

  const lista = customers.filter((c) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!c.full_name.toLowerCase().includes(q) && !String(c.phone).includes(q.replace(/\D/g, "") || "§") && !(c.sector || "").toLowerCase().includes(q)) return false;
    }
    if (onlyOpen && !(resumo[c.id] && resumo[c.id].aberto > 0)) return false;
    return true;
  });

  const totalAberto = customers.reduce((acc, c) => acc + (resumo[c.id] ? resumo[c.id].aberto : 0), 0);
  const viaQr = customers.filter((c) => c.source === "qr").length;

  function openNew() {
    setForm({ full_name: "", phone: "", sector: "", active: true });
    setEditing({});
  }

  function openEdit(c) {
    setForm({ full_name: c.full_name, phone: formatPhone(c.phone), sector: c.sector || "", active: c.active });
    setEditing(c);
  }

  async function submit() {
    const phone = form.phone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    if (form.full_name.trim().split(/\s+/).length < 2) {
      alert("Digite o nome completo (nome e sobrenome).");
      return;
    }
    if (!/^\d{10,11}$/.test(phone)) {
      alert("Telefone inválido. Use DDD + número.");
      return;
    }
    const ok = await onSave(editing && editing.id ? editing.id : null, {
      full_name: form.full_name.trim().replace(/\s+/g, " "),
      phone,
      sector: form.sector.trim() || null,
      active: form.active,
    });
    if (ok) setEditing(null);
  }

  function excluir(c) {
    const compras = sales.filter((s) => s.customer_id === c.id).length;
    if (compras > 0) {
      alert(
        `${c.full_name} tem ${compras} compra(s) ligada(s) ao cadastro, então não dá para excluir sem perder o histórico.\n\n` +
          "Se o problema é só o número errado, use Editar cliente e corrija o WhatsApp: as compras continuam com ela."
      );
      return;
    }
    requestDelete(`${c.full_name} · ${formatPhone(c.phone)}`, () => onDelete(c.id), "Excluir cliente");
  }

  function whatsappLink(c) {
    const r = resumo[c.id];
    const primeiro = c.full_name.split(" ")[0];
    const itens = (r ? r.abertoItens : [])
      .slice()
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .slice(-25)
      .map((s) => {
        const { product } = splitPersonProduct(s.product_name);
        return `• ${formatDatePt(s.date).slice(0, 5)} — ${s.qty > 1 ? s.qty + "x " : ""}${product} — ${brl(s.total)}`;
      });
    const texto = [
      `Oi, ${primeiro}! Aqui é da Loove Doceria 🧁`,
      "",
      itens.length ? "Segue seu extrato em aberto:" : "Você não tem nada em aberto com a gente. Obrigada! 💕",
      ...itens,
      ...(itens.length ? ["", `*Total: ${brl(r.aberto)}*`] : []),
      ...(itens.length && pixCfg
        ? ["", "Para pagar, copie o código abaixo e cole no app do banco em *Pix copia e cola* (o valor já vai preenchido):", "", buildPixPayload(pixCfg, r.aberto)]
        : []),
      ...(itens.length ? ["", "Qualquer dúvida é só chamar. Obrigada! 💕"] : []),
    ].join("\n");
    return `https://wa.me/55${c.phone}?text=${encodeURIComponent(texto)}`;
  }

  // HTML do cartaz A4 (usado na prévia e na impressão)
  const posterHtml = qrDataUrl
    ? `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cartaz QR — Loove Doceria</title>
      <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700&family=Plus+Jakarta+Sans:wght@500;700;800&display=swap" rel="stylesheet">
      <style>
        @page { size: A4; margin: 0; }
        html, body { overflow: hidden; } body { margin: 0; font-family: "Plus Jakarta Sans", sans-serif; color: #3b2a2e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .poster { width: 210mm; height: 297mm; box-sizing: border-box; padding: 18mm 16mm; display: flex; flex-direction: column; align-items: center; text-align: center;
          background: radial-gradient(160mm 90mm at 50% -10mm, #f6d5db, transparent 70%), #fcf7f5; }
        .logo { width: 30mm; height: 30mm; border-radius: 9mm; object-fit: cover; box-shadow: 0 0 0 2.5mm #fbecee; }
        h1 { font-family: "Fraunces", serif; font-size: 32pt; margin: 7mm 0 2mm; line-height: 1.05; }
        .sub { font-size: 15pt; color: #8c777b; margin: 0 0 7mm; }
        .aviso { margin-top: 7mm; background: #c95c70; color: #fff; border-radius: 6mm; padding: 4.5mm 7mm; font-size: 14.5pt; line-height: 1.35; max-width: 160mm; }
        .aviso b { font-weight: 800; }
        .aviso small { display: block; font-size: 10.5pt; opacity: .9; margin-top: 1mm; }
        .qr { background: #fff; border-radius: 9mm; padding: 8mm; box-shadow: 0 6mm 14mm -8mm rgba(91,52,60,.35); border: 1.2mm solid #c95c70; }
        .qr img { width: 88mm; height: 88mm; display: block; }
        .steps { display: flex; gap: 6mm; margin-top: 9mm; width: 100%; }
        .step { flex: 1; background: #fff; border-radius: 6mm; padding: 6mm 4mm; border: 0.4mm solid #eedfe1; }
        .n { width: 10mm; height: 10mm; border-radius: 50%; background: #c95c70; color: #fff; font-weight: 800; display: flex; align-items: center; justify-content: center; margin: 0 auto 3mm; font-size: 13pt; }
        .step b { display: block; font-size: 13pt; margin-bottom: 1mm; }
        .step span { font-size: 10.5pt; color: #8c777b; }
        .url { margin-top: auto; padding-top: 6mm; font-size: 10pt; color: #8c777b; }
      </style></head><body>
      <div class="poster">
        <img class="logo" src="${PUBLIC_SITE_URL}/logo.png" />
        <div class="aviso">📢 <b>A partir de agora</b>, para anotar sua compra<br/>das <b>comidinhas da Ju</b>, é pelo <b>QR Code</b>!<small>Nada de caderno: é só escanear, escolher e confirmar 💕</small></div>
        <h1>Pegou uma comidinha?<br/>Registra aqui!</h1>
        <p class="sub">Aponte a câmera do celular para o QR Code</p>
        <div class="qr"><img src="${qrDataUrl}" /></div>
        <div class="steps">
          <div class="step"><div class="n">1</div><b>Escaneie</b><span>No 1º acesso, nome e WhatsApp</span></div>
          <div class="step"><div class="n">2</div><b>Escolha</b><span>Toque no que você pegou</span></div>
          <div class="step"><div class="n">3</div><b>Confirme</b><span>Pronto! Vai para a sua conta</span></div>
        </div>
        <div class="url">${pedidoUrl}</div>
      </div>
      </body></html>`
    : "";

  const posterFrameRef = useRef(null);

  function imprimirCartaz() {
    const frame = posterFrameRef.current;
    if (frame && frame.contentWindow) {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    }
  }

  return (
    <div>
      <SectionTitleWithBack
        title="Clientes & QR"
        subtitle="Quem compra no fiado, com WhatsApp para cobrança"
        onBack={() => setView("dashboard")}
        onAction={openNew}
        actionLabel="Novo cliente"
        extra={
          <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => setPixOpen(true)}
            style={{ background: pixCfg ? "var(--ok-soft)" : "#fff", color: pixCfg ? "var(--ok)" : "var(--ink)", border: `1px solid ${pixCfg ? "var(--ok-line)" : "var(--line)"}`, borderRadius: 12, padding: "11px 16px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
            title={pixCfg ? "Pix configurado: aparece no extrato do cliente" : "Configurar o Pix para o cliente pagar pelo extrato"}
          >
            <Banknote size={16} /> {pixCfg ? "Pix ativo" : "Configurar Pix"}
          </button>
          <button
            onClick={() => setQrOpen(true)}
            style={{ background: "var(--ink)", color: "#fff", border: "none", borderRadius: 12, padding: "11px 16px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
          >
            <QrCode size={16} /> Cartaz do QR
          </button>
          </div>
        }
      />

      <Modal isOpen={qrOpen} onClose={() => setQrOpen(false)} title="Cartaz do QR Code" maxWidth={520}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
          <div style={{ width: 318, maxWidth: "100%", aspectRatio: "210 / 297", borderRadius: 14, overflow: "hidden", border: "1px solid var(--line)", boxShadow: "var(--shadow-md)", background: "#fff", position: "relative" }}>
            {posterHtml ? (
              <iframe
                ref={posterFrameRef}
                title="Prévia do cartaz"
                scrolling="no"
                srcDoc={posterHtml}
                style={{ width: 794, height: 1123, border: "none", transform: "scale(0.4)", transformOrigin: "top left", position: "absolute", top: 0, left: 0 }}
              />
            ) : (
              <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}><Loader2 className="spin" /></div>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--muted)", wordBreak: "break-all" }}>{pedidoUrl}</div>
          <div style={{ display: "flex", gap: 10, width: "100%" }}>
            <button style={{ ...primaryBtnStyle, flex: 1, marginTop: 0 }} onClick={imprimirCartaz} disabled={!posterHtml}>Imprimir / salvar PDF</button>
            <button
              style={{ flex: 1, border: "1px solid var(--line)", background: "#fff", borderRadius: 12, fontWeight: 700, fontSize: 14, color: "var(--ink)", cursor: "pointer" }}
              onClick={() => window.open(pedidoUrl, "_blank")}
            >
              Abrir página do QR
            </button>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
            Na janela de impressão, escolha a impressora ou "Salvar como PDF". Para mudar o que aparece no QR, use o Cardápio do dia.
          </div>
        </div>
      </Modal>

      <Modal isOpen={pixOpen} onClose={() => setPixOpen(false)} title="Pix para pagamento" maxWidth={480}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
            Com o Pix configurado, o cliente vê no extrato do QR um botão para copiar o código Pix com o valor em aberto já preenchido.
            O mesmo código vai junto na mensagem de cobrança do WhatsApp. A baixa continua manual: quando o dinheiro cair, marque as vendas como pagas.
          </div>
          <div>
            <FieldLabel>Tipo de chave</FieldLabel>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {PIX_TIPOS.map((t) => (
                <ToggleButton key={t.key} active={pixForm.tipo === t.key} onClick={() => setPixForm({ ...pixForm, tipo: t.key })}>
                  {t.label}
                </ToggleButton>
              ))}
            </div>
          </div>
          <div>
            <FieldLabel>Chave Pix</FieldLabel>
            <input
              style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
              value={pixForm.chave}
              onChange={(e) => setPixForm({ ...pixForm, chave: e.target.value })}
              inputMode={pixForm.tipo === "celular" || pixForm.tipo === "cpf" ? "numeric" : "text"}
              placeholder={{ celular: "(11) 99999-9999", cpf: "Somente números", email: "voce@email.com", aleatoria: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" }[pixForm.tipo]}
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <FieldLabel>Nome de quem recebe</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} value={pixForm.nome} onChange={(e) => setPixForm({ ...pixForm, nome: e.target.value })} placeholder="Como aparece no banco" />
            </div>
            <div>
              <FieldLabel>Cidade</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} value={pixForm.cidade} onChange={(e) => setPixForm({ ...pixForm, cidade: e.target.value })} placeholder="Ex: São Paulo" />
            </div>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Dica: depois de salvar, faça um Pix de teste de R$ 0,01 pelo extrato para conferir se cai na conta certa.</div>
          <button style={primaryBtnStyle} onClick={salvarPix} disabled={pixSaving}>{pixSaving ? "Salvando..." : "Salvar Pix"}</button>
        </div>
      </Modal>

      <Modal isOpen={vinculando !== null} onClose={() => setVinculando(null)} title={vinculando ? `Vincular vendas — ${vinculando.full_name}` : ""} maxWidth={620}>
        {vinculando && <VincularVendas cliente={vinculando} sales={sales} onBulkUpdate={onBulkUpdate} />}
      </Modal>

      <Modal isOpen={editing !== null} onClose={() => setEditing(null)} title={editing && editing.id ? "Editar cliente" : "Novo cliente"} maxWidth={480}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <FieldLabel>Nome completo</FieldLabel>
            <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Ex: Leonardo dos Santos" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <FieldLabel>WhatsApp</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="(11) 99999-9999" />
            </div>
            <div>
              <FieldLabel>Setor</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} placeholder="Opcional" />
            </div>
          </div>
          {editing && editing.id && (
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "var(--ink-2)", cursor: "pointer" }}>
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} style={{ width: 18, height: 18, accentColor: "var(--brand)" }} />
              Cliente ativo (desmarque para bloquear o uso do QR)
            </label>
          )}
          <button style={primaryBtnStyle} onClick={submit}>Salvar</button>
        </div>
      </Modal>

      <div style={{ display: "inline-flex", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, padding: 4, gap: 4, marginBottom: 16 }}>
        {[
          ["clientes", "Clientes"],
          ["vendas", "Vendas do QR por dia"],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setAba(k)}
            style={{ border: "none", borderRadius: 9, padding: "9px 16px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", background: aba === k ? "var(--brand)" : "transparent", color: aba === k ? "#fff" : "var(--ink-2)" }}
          >
            {label}
          </button>
        ))}
      </div>

      {aba === "vendas" ? (
        <VendasQrDia customers={customers} />
      ) : (
      <>
      <div className="grid-2-mobile" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 16 }}>
        <StatPill label="Clientes cadastrados" value={customers.length} />
        <StatPill label="Cadastrados pelo QR" value={viaQr} color="var(--cocoa)" />
        <StatPill label="Em aberto (cadastrados)" value={brl(totalAberto)} color="var(--danger)" />
      </div>

      <Panel>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <Search size={15} color="var(--muted-2)" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
            <input style={{ ...inputStyle, padding: "9px 12px 9px 34px", width: 300, maxWidth: "100%", boxSizing: "border-box" }} placeholder="Buscar nome, telefone ou setor..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 600, color: "var(--ink-2)", cursor: "pointer" }}>
            <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} style={{ width: 16, height: 16, accentColor: "var(--brand)" }} />
            Só quem tem valor em aberto
          </label>
        </div>

        {customers.length === 0 ? (
          <EmptyState text="Nenhum cliente ainda. Eles aparecem aqui quando se cadastram pelo QR Code, ou você pode cadastrar manualmente." />
        ) : lista.length === 0 ? (
          <EmptyState text="Nenhum cliente encontrado com esse filtro." />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            {lista.map((c) => {
              const r = resumo[c.id] || { aberto: 0, ciclo: 0, ultima: null };
              return (
                <div key={c.id} className="card-interactive" style={{ background: "var(--surface)", border: "1px solid var(--line-soft)", borderRadius: 16, padding: "14px 16px", opacity: c.active ? 1 : 0.55, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 40, height: 40, borderRadius: 12, background: "var(--brand-soft)", color: "var(--brand)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, flexShrink: 0 }}>
                      {c.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", lineHeight: 1.3, overflowWrap: "anywhere" }}>
                        {c.full_name}
                        {c.source === "qr" && <QrBadge />}
                        {avisosPix.some((a) => a.customer_id === c.id) && (
                          <span title="Avisou no QR que pagou via Pix: confira no banco" style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, letterSpacing: "0.4px", padding: "2px 6px", borderRadius: 6, background: "var(--gold-soft)", color: "var(--gold)", verticalAlign: "middle" }}>
                            AVISOU PIX
                          </span>
                        )}
                        {!c.active && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, color: "var(--muted)" }}>INATIVO</span>}
                      </div>
                      <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                        {formatPhone(c.phone)}{c.sector ? ` · ${c.sector}` : ""}{r.ultima ? ` · última compra ${formatDatePt(r.ultima).slice(0, 5)}` : ""}
                      </div>
                    </div>
                    <Acoes
                      titulo={c.full_name}
                      acoes={[
                        { label: "Vincular vendas lançadas à mão", icon: Link2, color: "var(--cocoa)", onClick: () => setVinculando(c) },
                        { label: "Editar cliente", icon: Pencil, color: "var(--brand)", onClick: () => openEdit(c) },
                        { label: "Excluir cliente", icon: Trash2, color: "var(--danger)", onClick: () => excluir(c) },
                      ]}
                    />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12, gap: 10 }}>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      Em aberto <b style={{ color: r.aberto > 0 ? "var(--danger)" : "var(--ok)", fontSize: 15 }}>{brl(r.aberto)}</b>
                      <span style={{ marginLeft: 8 }}>· ciclo {brl(r.ciclo)}</span>
                    </div>
                    <a
                      href={whatsappLink(c)}
                      target="_blank"
                      rel="noreferrer"
                      className="toque"
                      style={{ boxSizing: "border-box", display: "flex", alignItems: "center", gap: 6, background: "#e7f7ee", color: "#17713f", borderRadius: 10, padding: "9px 14px", fontSize: 12.5, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" }}
                      title="Abrir o WhatsApp com o extrato pronto para enviar"
                    >
                      <MessageCircle size={14} /> Cobrar
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
      </>
      )}
    </div>
  );
}

// Normaliza nomes para comparar ("Camíla  maciel" = "camila maciel")
export function normNome(t) {
  return String(t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Liga, à mão, as vendas lançadas em "Vendas Empresa" (Pessoa — Produto) a um cliente cadastrado.
// Nada é automático: a Loove escolhe quais nomes são dessa pessoa.
export function VincularVendas({ cliente, sales, onBulkUpdate }) {
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState(new Set());
  const [aberto, setAberto] = useState(null); // nome expandido para ver as compras
  const [salvando, setSalvando] = useState(false);

  const tokensCliente = normNome(cliente.full_name).split(" ").filter((t) => t.length > 1);
  const primeiro = tokensCliente[0] || "";

  function agrupar(lista) {
    const g = {};
    lista.forEach((s) => {
      const { person } = splitPersonProduct(s.product_name);
      const k = personKey(person);
      if (!k) return;
      const r = (g[k] = g[k] || { key: k, nome: person.trim(), ids: [], itens: [], n: 0, aberto: 0, total: 0, ultima: null });
      r.ids.push(s.id);
      r.itens.push(s);
      r.n += 1;
      r.total += Number(s.total || 0);
      if (s.status !== "Pago") r.aberto += Number(s.total || 0);
      if (!r.ultima || s.date > r.ultima) r.ultima = s.date;
    });
    return Object.values(g);
  }

  // Nomes lançados à mão que ainda não estão ligados a ninguém — só compras EM ABERTO.
  // As já pagas ficam como estão (sem vínculo) e nunca aparecem para o cliente.
  const livres = useMemo(() => {
    const grupos = agrupar(sales.filter((s) => !s.customer_id && s.source !== "qr" && s.status !== "Pago" && (s.product_name || "").includes("—")));
    grupos.forEach((g) => {
      const t = normNome(g.nome).split(" ").filter(Boolean);
      const comuns = t.filter((x) => tokensCliente.includes(x)).length;
      g.score = (t[0] === primeiro ? 2 : 0) + comuns;
    });
    return grupos.sort((a, b) => b.score - a.score || b.aberto - a.aberto || a.nome.localeCompare(b.nome));
  }, [sales, cliente.id]);

  // Vendas lançadas à mão que já estão ligadas a este cliente
  const ligados = useMemo(
    () => agrupar(sales.filter((s) => s.customer_id === cliente.id && s.source !== "qr")).sort((a, b) => a.nome.localeCompare(b.nome)),
    [sales, cliente.id]
  );

  const q = normNome(busca);
  const visiveis = livres.filter((g) => (q ? normNome(g.nome).includes(q) : true));
  const parecidos = visiveis.filter((g) => g.score > 0);
  const outros = visiveis.filter((g) => g.score === 0);

  const selecionados = livres.filter((g) => marcados.has(g.key));
  const qtdCompras = selecionados.reduce((a, g) => a + g.n, 0);
  const qtdAberto = selecionados.reduce((a, g) => a + g.aberto, 0);

  function toggle(k) {
    setMarcados((prev) => {
      const n = new Set(prev);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });
  }

  async function vincular() {
    if (!selecionados.length) return;
    const ok = window.confirm(
      `Vincular ${qtdCompras} compra(s) (${selecionados.map((g) => g.nome).join(", ")}) a ${cliente.full_name}?\n\nElas passam a aparecer no extrato do QR e no valor do Pix dessa pessoa.`
    );
    if (!ok) return;
    setSalvando(true);
    const ids = selecionados.flatMap((g) => g.ids);
    const feito = await onBulkUpdate(ids, { customer_id: cliente.id }, `${ids.length} compra(s) vinculada(s) a ${cliente.full_name}.`);
    setSalvando(false);
    if (feito) setMarcados(new Set());
  }

  async function desvincular(g) {
    const ok = window.confirm(`Desvincular ${g.n} compra(s) de "${g.nome}" de ${cliente.full_name}?`);
    if (!ok) return;
    setSalvando(true);
    await onBulkUpdate(g.ids, { customer_id: null }, `${g.n} compra(s) desvinculada(s).`);
    setSalvando(false);
  }

  const linha = (g, modo) => (
    <div key={g.key} style={{ border: "1px solid var(--line-soft)", borderRadius: 12, background: marcados.has(g.key) ? "var(--brand-soft)" : "var(--surface)", marginBottom: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px" }}>
        {modo === "livre" && (
          <input type="checkbox" checked={marcados.has(g.key)} onChange={() => toggle(g.key)} style={{ width: 18, height: 18, accentColor: "var(--brand)", flexShrink: 0, cursor: "pointer" }} />
        )}
        <div style={{ flex: 1, minWidth: 0, cursor: modo === "livre" ? "pointer" : "default" }} onClick={() => modo === "livre" && toggle(g.key)}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)" }}>{g.nome}</div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>
            {modo === "livre" ? (
              <>{g.n} compra(s) em aberto · <b style={{ color: "var(--danger)" }}>{brl(g.aberto)}</b></>
            ) : (
              <>{g.n} compra(s) · em aberto <b style={{ color: g.aberto > 0 ? "var(--danger)" : "var(--ok)" }}>{brl(g.aberto)}</b></>
            )}
            {g.ultima ? ` · última ${formatDatePt(g.ultima).slice(0, 5)}` : ""}
          </div>
        </div>
        <button
          onClick={() => setAberto(aberto === g.key + modo ? null : g.key + modo)}
          style={{ border: "1px solid var(--line)", background: "#fff", borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 700, color: "var(--ink-2)", cursor: "pointer" }}
        >
          {aberto === g.key + modo ? "Ocultar" : "Ver"}
        </button>
        {modo === "ligado" && (
          <button onClick={() => desvincular(g)} disabled={salvando} style={{ border: "1px solid var(--line)", background: "#fff", borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 700, color: "var(--danger)", cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}>
            <Unlink size={13} /> Desvincular
          </button>
        )}
      </div>
      {aberto === g.key + modo && (
        <div style={{ borderTop: "1px solid var(--line-soft)", padding: "6px 12px 10px", maxHeight: 220, overflowY: "auto" }}>
          {g.itens
            .slice()
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .map((s) => (
              <div key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, padding: "4px 0", color: "var(--ink-2)" }}>
                <span>{formatDatePt(s.date).slice(0, 5)} · {Number(s.qty) > 1 ? `${s.qty}x ` : ""}{splitPersonProduct(s.product_name).product}</span>
                <span style={{ whiteSpace: "nowrap" }}>
                  {brl(s.total)} <span style={{ color: s.status === "Pago" ? "var(--ok)" : "var(--gold)", fontWeight: 700 }}>{s.status === "Pago" ? "pago" : "aberto"}</span>
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
        Escolha quais nomes lançados à mão em <b>Vendas Empresa</b> são de <b>{cliente.full_name}</b>. Só as compras <b>em aberto</b> são vinculadas: elas passam a aparecer no extrato do QR, no valor do Pix e na cobrança pelo WhatsApp. As já pagas ficam como estão e o cliente não vê.
      </div>

      {ligados.length > 0 && (
        <div>
          <FieldLabel>Já vinculadas a {cliente.full_name.split(" ")[0]}</FieldLabel>
          {ligados.map((g) => linha(g, "ligado"))}
        </div>
      )}

      <div style={{ position: "relative" }}>
        <Search size={15} color="var(--muted-2)" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
        <input style={{ ...inputStyle, padding: "9px 12px 9px 34px", width: "100%", boxSizing: "border-box" }} placeholder="Buscar nome lançado à mão..." value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      <div style={{ maxHeight: 360, overflowY: "auto", paddingRight: 2 }}>
        {livres.length === 0 ? (
          <EmptyState text="Não há compras em aberto lançadas à mão sem vínculo." />
        ) : visiveis.length === 0 ? (
          <EmptyState text="Nenhum nome encontrado com essa busca." />
        ) : (
          <>
            {parecidos.length > 0 && (
              <>
                <FieldLabel>Nomes parecidos</FieldLabel>
                {parecidos.map((g) => linha(g, "livre"))}
              </>
            )}
            {outros.length > 0 && (
              <>
                <FieldLabel>{parecidos.length ? "Outros nomes" : "Nomes lançados à mão"}</FieldLabel>
                {outros.map((g) => linha(g, "livre"))}
              </>
            )}
          </>
        )}
      </div>

      <button style={{ ...primaryBtnStyle, marginTop: 0, opacity: selecionados.length && !salvando ? 1 : 0.55 }} onClick={vincular} disabled={!selecionados.length || salvando}>
        {salvando
          ? "Salvando..."
          : selecionados.length
          ? `Vincular ${qtdCompras} compra(s) em aberto · ${brl(qtdAberto)}`
          : "Marque os nomes que são desta pessoa"}
      </button>
    </div>
  );
}

// Vendas registradas pelo QR Code em uma data escolhida
export function VendasQrDia({ customers }) {
  const [date, setDate] = useState(todayISO());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  async function carregar(d = date) {
    setLoading(true);
    setErro("");
    const { data, error } = await supabase
      .from("sales")
      .select("id, created_at, date, product_name, qty, total, status, customer_id")
      .eq("source", "qr")
      .eq("date", d)
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) setErro("Erro ao carregar as vendas: " + error.message);
    setRows(data || []);
    setLoading(false);
  }

  useEffect(() => {
    carregar(date);
  }, [date]);

  const nomePorId = useMemo(() => {
    const m = {};
    customers.forEach((c) => (m[c.id] = c.full_name));
    return m;
  }, [customers]);

  const linhas = rows.map((s) => {
    const { person, product } = splitPersonProduct(s.product_name);
    return { ...s, cliente: nomePorId[s.customer_id] || person, produto: product };
  });

  const total = linhas.reduce((a, s) => a + Number(s.total || 0), 0);
  const pago = linhas.filter((s) => s.status === "Pago").reduce((a, s) => a + Number(s.total || 0), 0);
  const itens = linhas.reduce((a, s) => a + Number(s.qty || 0), 0);
  const clientes = new Set(linhas.map((s) => s.customer_id || s.cliente)).size;

  const porProduto = useMemo(() => {
    const m = {};
    linhas.forEach((s) => {
      const r = (m[s.produto] = m[s.produto] || { qty: 0, total: 0 });
      r.qty += Number(s.qty || 0);
      r.total += Number(s.total || 0);
    });
    return Object.entries(m).sort((a, b) => b[1].total - a[1].total);
  }, [rows, nomePorId]);

  const hoje = todayISO();
  const label = date === hoje ? "hoje" : date === addDaysISO(hoje, -1) ? "ontem" : formatDatePt(date);
  const chip = (active) => ({
    padding: "8px 14px",
    borderRadius: 10,
    border: active ? "1.5px solid var(--brand)" : "1px solid var(--line)",
    background: active ? "var(--brand-soft)" : "var(--surface)",
    color: active ? "var(--brand)" : "var(--ink-2)",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
  });
  const hora = (ts) => (ts ? new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "");

  return (
    <div>
      <Panel style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button style={chip(false)} onClick={() => setDate(addDaysISO(date, -1))} aria-label="Dia anterior"><ChevronLeft size={15} /></button>
            <button style={chip(date === hoje)} onClick={() => setDate(hoje)}>Hoje</button>
            <button style={chip(date === addDaysISO(hoje, -1))} onClick={() => setDate(addDaysISO(hoje, -1))}>Ontem</button>
            <input type="date" value={date} max={hoje} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ ...inputStyle, padding: "8px 12px" }} />
            <button style={{ ...chip(false), opacity: date >= hoje ? 0.4 : 1 }} disabled={date >= hoje} onClick={() => setDate(addDaysISO(date, 1))} aria-label="Próximo dia"><ChevronRight size={15} /></button>
          </div>
          <button style={chip(false)} onClick={() => carregar()} disabled={loading}>{loading ? "Carregando..." : "Atualizar"}</button>
        </div>
      </Panel>

      <div className="grid-2-mobile" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
        <StatPill label={`Vendido ${label}`} value={brl(total)} color="var(--ok)" />
        <StatPill label="Em aberto" value={brl(total - pago)} color="var(--danger)" />
        <StatPill label="Itens" value={itens} />
        <StatPill label="Clientes" value={clientes} color="var(--cocoa)" />
      </div>

      {porProduto.length > 0 && (
        <Panel title="Por produto" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {porProduto.map(([nome, r]) => (
              <span key={nome} style={{ fontSize: 13, fontWeight: 600, background: "var(--brand-soft)", color: "var(--brand)", borderRadius: 999, padding: "6px 12px" }}>
                {r.qty}x {nome} · {brl(r.total)}
              </span>
            ))}
          </div>
        </Panel>
      )}

      <Panel title={`Compras pelo QR — ${formatDatePt(date)}`} subtitle={linhas.length ? `${linhas.length} registro(s), do mais recente para o mais antigo` : undefined}>
        {erro ? (
          <EmptyState text={erro} />
        ) : loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 24 }}><Loader2 className="spin" /></div>
        ) : linhas.length === 0 ? (
          <EmptyState text={`Nenhuma compra pelo QR em ${formatDatePt(date)}.`} />
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {linhas.map((s) => (
              <div key={s.id} style={{ display: "grid", gridTemplateColumns: "56px minmax(0, 1.3fr) minmax(0, 1.2fr) auto auto", alignItems: "center", gap: 12, padding: "11px 4px", borderBottom: "1px solid var(--line-soft)", fontSize: 14 }} className="qr-venda-row">
                <span style={{ color: "var(--muted)", fontWeight: 600, fontSize: 13 }}>{hora(s.created_at)}</span>
                <span style={{ fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.cliente}</span>
                <span style={{ color: "var(--ink-2)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{Number(s.qty) > 1 ? `${s.qty}x ` : ""}{s.produto}</span>
                <span style={{ fontWeight: 700, color: "var(--ink)" }}>{brl(s.total)}</span>
                <span style={{ fontSize: 11.5, fontWeight: 700, borderRadius: 999, padding: "3px 9px", background: s.status === "Pago" ? "var(--ok-soft)" : "var(--gold-soft)", color: s.status === "Pago" ? "var(--ok)" : "var(--gold)" }}>
                  {s.status === "Pago" ? "Pago" : "Em aberto"}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
