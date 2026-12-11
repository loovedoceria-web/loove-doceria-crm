import { useState, useMemo } from "react";
import { Receipt } from "lucide-react";
import { brl, formatDatePt } from "../utils/formatacao";
import { formatMonthKey, todayISO } from "../utils/datas";
import { inputStyle, primaryBtnStyle } from "../componentes/estilos";
import {
  EmptyState,
  FieldLabel,
  ListRow,
  Modal,
  MonthPicker,
  Panel,
  SectionTitleWithBack,
  StatPill,
} from "../componentes/ui";

export const CATEGORIAS_GASTO = [
  "Ingredientes",
  "Embalagem",
  "Aluguel",
  "Marketing",
  "Equipamentos",
  "Outros",
];

// ─── MÓDULO: GASTOS ───────────────────────────────────────────────────────────
export function Gastos({ expenses, onAdd, onUpdate, onRemove, requestDelete, setView }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(CATEGORIAS_GASTO[0]);
  const [value, setValue] = useState("");
  const [date, setDate] = useState(todayISO());

  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [filterCat, setFilterCat] = useState("Todas");

  function resetForm() {
    setEditingId(null);
    setDescription("");
    setValue("");
    setCategory(CATEGORIAS_GASTO[0]);
    setDate(todayISO());
  }

  function openNew() {
    resetForm();
    setIsModalOpen(true);
  }

  function startEdit(g) {
    setEditingId(g.id);
    setDescription(g.description);
    setValue(String(g.value));
    setCategory(g.category);
    setDate(g.date);
    setIsModalOpen(true);
  }

  async function submit() {
    if (!description || !value || !date) return;
    const payload = { date, description, category, value: Number(value) };
    const success = editingId ? await onUpdate(editingId, payload) : await onAdd(payload);
    if (success !== false) {
      resetForm();
      setIsModalOpen(false);
    }
  }

  const doMes = useMemo(() => expenses.filter((g) => g.date && g.date.slice(0, 7) === month), [expenses, month]);
  const filtered = filterCat === "Todas" ? doMes : doMes.filter((g) => g.category === filterCat);
  const totalMes = doMes.reduce((acc, g) => acc + Number(g.value), 0);

  const porCategoria = CATEGORIAS_GASTO.map((c) => ({
    cat: c,
    total: doMes.filter((g) => g.category === c).reduce((acc, g) => acc + Number(g.value), 0),
  }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <div>
      <SectionTitleWithBack
        title="Gastos"
        subtitle="Lance as compras e contas para ver o lucro real"
        onBack={() => setView("dashboard")}
        onAction={openNew}
        actionLabel="Novo Gasto"
      />

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingId ? "Editar Gasto" : "Registrar Novo Gasto"}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <FieldLabel>Descrição do gasto</FieldLabel>
            <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} placeholder="Ex: Compra de leite condensado" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <div>
              <FieldLabel>Valor (R$)</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" step="0.01" placeholder="0,00" value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Categoria</FieldLabel>
              <select style={{ ...inputStyle, width: "100%", boxSizing: "border-box", cursor: "pointer" }} value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIAS_GASTO.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Data</FieldLabel>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          <button style={primaryBtnStyle} onClick={submit}>{editingId ? "Salvar Alterações" : "Registrar Gasto"}</button>
        </div>
      </Modal>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)", gap: 16, marginBottom: 16 }}>
        <StatPill label={`Total em ${formatMonthKey(month)}`} value={brl(totalMes)} color="var(--danger)" />
        <div style={{ background: "var(--surface)", border: "1px solid var(--line-soft)", borderRadius: 14, padding: "10px 16px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {porCategoria.length === 0 ? (
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Nenhum gasto neste mês.</span>
          ) : (
            porCategoria.map((c) => (
              <span key={c.cat} style={{ fontSize: 12.5, fontWeight: 600, background: "var(--danger-soft)", color: "var(--danger)", borderRadius: 999, padding: "5px 12px" }}>
                {c.cat}: {brl(c.total)}
              </span>
            ))
          )}
        </div>
      </div>

      <Panel>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
          <MonthPicker value={month} onChange={setMonth} />
          <select style={{ ...inputStyle, padding: "9px 12px", cursor: "pointer" }} value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="Todas">Todas as categorias</option>
            {CATEGORIAS_GASTO.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
          {filtered.length === 0 && <div style={{ gridColumn: "span 2" }}><EmptyState text="Nenhum gasto registrado neste mês." /></div>}
          {filtered.map((g) => (
            <ListRow
              key={g.id}
              icon={<Receipt size={17} />}
              title={g.description}
              subtitle={`${formatDatePt(g.date)} · ${g.category}`}
              value={brl(g.value)}
              valueColor="var(--danger)"
              onEdit={() => startEdit(g)}
              onDelete={() => requestDelete(`${g.description} (${brl(g.value)})`, () => onRemove(g.id), "Excluir Gasto")}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
}
