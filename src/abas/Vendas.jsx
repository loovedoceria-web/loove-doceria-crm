import { useState, useMemo } from "react";
import { Pencil, Search, Trash2 } from "lucide-react";
import { brl, formatDatePt } from "../utils/formatacao";
import { addDaysISO, todayISO } from "../utils/datas";
import { isEmpresaSale } from "../utils/vendas";
import { inputStyle, primaryBtnStyle } from "../componentes/estilos";
import {
  Acoes,
  EmptyState,
  FieldLabel,
  Modal,
  MonthPicker,
  Panel,
  SectionTitleWithBack,
  StatPill,
  ToggleButton,
} from "../componentes/ui";

export const FORMAS_PAGAMENTO = ["Dinheiro", "PIX", "Cartão de Crédito", "Cartão de Débito"];

// ─── MÓDULO: VENDAS (BALCÃO) ──────────────────────────────────────────────────
export function Vendas({ products, sales, onAdd, onUpdate, onRemove, requestDelete, setView }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [mode, setMode] = useState("catalogo");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(1);
  const [manualDesc, setManualDesc] = useState("");
  const [manualValue, setManualValue] = useState("");
  const [payment, setPayment] = useState(FORMAS_PAGAMENTO[0]);
  const [date, setDate] = useState(todayISO());

  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [search, setSearch] = useState("");
  const [filterPayment, setFilterPayment] = useState("Todas");

  function resetForm() {
    setEditingId(null);
    setMode("catalogo");
    setProductId("");
    setQty(1);
    setManualDesc("");
    setManualValue("");
    setPayment(FORMAS_PAGAMENTO[0]);
    setDate(todayISO());
  }

  function openNew() {
    resetForm();
    setIsModalOpen(true);
  }

  function startEdit(sale) {
    setEditingId(sale.id);
    setMode("manual");
    setManualDesc(sale.product_name);
    setManualValue(String(sale.total));
    setQty(sale.qty || 1);
    setPayment(sale.payment);
    setDate(sale.date);
    setIsModalOpen(true);
  }

  const selectedProduct = products.find((x) => String(x.id) === String(productId));
  const previewTotal = mode === "catalogo" && selectedProduct ? selectedProduct.price * (Number(qty) || 1) : Number(manualValue) || 0;

  async function submit() {
    let payload;
    if (mode === "catalogo") {
      if (!selectedProduct) return;
      payload = { date, product_name: selectedProduct.name, qty: Number(qty) || 1, total: selectedProduct.price * (Number(qty) || 1), payment };
    } else {
      if (!manualDesc || !manualValue) return;
      payload = { date, product_name: manualDesc, qty: Number(qty) || 1, total: Number(manualValue), payment };
    }
    const success = editingId ? await onUpdate(editingId, payload) : await onAdd(payload);
    if (success !== false) {
      resetForm();
      setIsModalOpen(false);
    }
  }

  const salesNormais = useMemo(() => sales.filter((s) => !isEmpresaSale(s)), [sales]);
  const filtered = useMemo(() => {
    return salesNormais.filter((s) => {
      if (!s.date || s.date.slice(0, 7) !== month) return false;
      if (filterPayment !== "Todas" && s.payment !== filterPayment) return false;
      if (search.trim() && !(s.product_name || "").toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [salesNormais, month, filterPayment, search]);

  // Agrupa por dia, do mais recente para o mais antigo
  const dias = useMemo(() => {
    const m = new Map();
    filtered.forEach((s) => (m.has(s.date) ? m.get(s.date).push(s) : m.set(s.date, [s])));
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [filtered]);

  const totalMes = filtered.reduce((acc, s) => acc + Number(s.total), 0);
  const qtdItens = filtered.reduce((acc, s) => acc + Number(s.qty || 1), 0);
  const ticket = filtered.length ? totalMes / filtered.length : 0;

  return (
    <div>
      <SectionTitleWithBack
        title="Vendas Balcão"
        subtitle="Vendas pagas na hora: dinheiro, PIX e cartão"
        onBack={() => setView("dashboard")}
        onAction={openNew}
        actionLabel="Registrar Venda"
      />

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingId ? "Editar Venda" : "Registrar Nova Venda"}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {!editingId && (
            <div style={{ display: "flex", gap: 8 }}>
              <ToggleButton active={mode === "catalogo"} onClick={() => setMode("catalogo")}>Do catálogo</ToggleButton>
              <ToggleButton active={mode === "manual"} onClick={() => setMode("manual")}>Valor livre</ToggleButton>
            </div>
          )}

          {mode === "catalogo" ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 12 }}>
              <div>
                <FieldLabel>Produto</FieldLabel>
                <select style={{ ...inputStyle, width: "100%", boxSizing: "border-box", cursor: "pointer" }} value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">Selecione o produto...</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {brl(p.price)}</option>)}
                </select>
              </div>
              <div>
                <FieldLabel>Quantidade</FieldLabel>
                <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 90px 130px", gap: 12 }}>
              <div>
                <FieldLabel>Descrição</FieldLabel>
                <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} placeholder="Ex: Kit festa" value={manualDesc} onChange={(e) => setManualDesc(e.target.value)} />
              </div>
              <div>
                <FieldLabel>Qtd.</FieldLabel>
                <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
              </div>
              <div>
                <FieldLabel>Valor total (R$)</FieldLabel>
                <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" step="0.01" placeholder="0,00" value={manualValue} onChange={(e) => setManualValue(e.target.value)} />
              </div>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <FieldLabel>Forma de pagamento</FieldLabel>
              <select style={{ ...inputStyle, width: "100%", boxSizing: "border-box", cursor: "pointer" }} value={payment} onChange={(e) => setPayment(e.target.value)}>
                {FORMAS_PAGAMENTO.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Data da venda</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--brand-soft)", borderRadius: 12, padding: "12px 16px" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>Total</span>
            <span style={{ fontSize: 20, fontWeight: 800, color: "var(--brand)" }}>{brl(previewTotal)}</span>
          </div>

          <button style={primaryBtnStyle} onClick={submit}>{editingId ? "Salvar Alterações" : "Registrar Venda"}</button>
        </div>
      </Modal>

      <div className="grid-2-mobile" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 16 }}>
        <StatPill label="Total no mês" value={brl(totalMes)} color="var(--ok)" />
        <StatPill label="Vendas / itens" value={`${filtered.length} / ${qtdItens}`} />
        <StatPill label="Ticket médio" value={brl(ticket)} />
      </div>

      <Panel>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
          <MonthPicker value={month} onChange={setMonth} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div style={{ position: "relative" }}>
              <Search size={15} color="var(--muted-2)" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
              <input style={{ ...inputStyle, padding: "9px 12px 9px 34px", width: 190 }} placeholder="Buscar produto..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select style={{ ...inputStyle, padding: "9px 12px", cursor: "pointer" }} value={filterPayment} onChange={(e) => setFilterPayment(e.target.value)}>
              <option value="Todas">Todas as formas</option>
              {FORMAS_PAGAMENTO.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
        </div>
        {filtered.length === 0 && <EmptyState text="Nenhuma venda de balcão neste mês." />}
        <div className="dias-balcao">
        {dias.map(([dia, itens]) => (
          <div key={dia}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, paddingBottom: 8, borderBottom: "1px solid var(--line)" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{dia === todayISO() ? "Hoje" : dia === addDaysISO(todayISO(), -1) ? "Ontem" : formatDatePt(dia)}</span>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>{itens.length} {itens.length === 1 ? "venda" : "vendas"} · <b style={{ color: "var(--ok)" }}>{brl(itens.reduce((acc, s) => acc + Number(s.total), 0))}</b></span>
            </div>
            {itens.map((s) => (
              <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 0", borderBottom: "1px solid var(--line-soft)" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", lineHeight: 1.3, overflowWrap: "anywhere" }}>{s.qty > 1 ? `${s.qty}x ` : ""}{s.product_name}</div>
                  <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>{s.payment}</div>
                </div>
                <span style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap" }}>{brl(s.total)}</span>
                <Acoes
                  titulo={`${s.product_name} (${brl(s.total)})`}
                  acoes={[
                    { label: "Editar venda", icon: Pencil, color: "var(--brand)", onClick: () => startEdit(s) },
                    { label: "Excluir venda", icon: Trash2, color: "var(--danger)", onClick: () => requestDelete(`${s.product_name} (${brl(s.total)})`, () => onRemove(s.id), "Excluir Venda") },
                  ]}
                />
              </div>
            ))}
          </div>
        ))}
        </div>
      </Panel>
    </div>
  );
}
