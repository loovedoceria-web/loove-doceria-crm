import { useState, useMemo } from "react";
import {
  Trash2,
  CheckCircle2,
  FileText,
  Pencil,
  RotateCcw,
} from "lucide-react";
import jsPDF from "jspdf";
import "jspdf-autotable";
import { brl, formatDatePt } from "../utils/formatacao";
import { todayISO } from "../utils/datas";
import { inputStyle, primaryBtnStyle } from "../componentes/estilos";
import { Acoes, EmptyState, Modal, SectionTitleWithBack } from "../componentes/ui";

export const STATUS_ENCOMENDA = ["Pendente", "Em Produção", "Entregue", "Finalizado"];

// ─── MÓDULO: ENCOMENDAS ────────────────────────────────────────────────────────
export function Encomendas({ orders, onAdd, onUpdate, onRemove, requestDelete, setView }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [clientName, setClientName] = useState("");
  const [product, setProduct] = useState("");
  const [qty, setQty] = useState("1");
  const [description, setDescription] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(todayISO());
  const [totalValue, setTotalValue] = useState("");
  const [advancePayment, setAdvancePayment] = useState("");
  const [status, setStatus] = useState(STATUS_ENCOMENDA[0]);

  const [filterStatus, setFilterStatus] = useState("Todos");

  function openCreateModal() {
    cancelEditOrder();
    setIsModalOpen(true);
  }

  function startEditOrder(order) {
    setEditingOrderId(order.id);
    setClientName(order.client_name);
    setProduct(order.product || order.description || "");
    setQty(order.qty || "1");
    setDescription(order.description && order.product ? order.description : "");
    setDeliveryDate(order.delivery_date);
    setTotalValue(order.total_value);
    setAdvancePayment(order.advance_payment || "0");
    setStatus(order.status);
    setIsModalOpen(true);
  }

  function cancelEditOrder() {
    setEditingOrderId(null);
    setClientName("");
    setProduct("");
    setQty("1");
    setDescription("");
    setDeliveryDate(todayISO());
    setTotalValue("");
    setAdvancePayment("");
    setStatus(STATUS_ENCOMENDA[0]);
    setIsModalOpen(false);
  }

  async function submit() {
    if (!clientName.trim() || !product.trim() || !deliveryDate || !totalValue) {
      alert("Preencha cliente, produto, data de entrega e valor total.");
      return;
    }

    const payload = {
      client_name: clientName.trim(),
      product: product.trim(),
      qty: Math.max(1, parseInt(qty) || 1),
      description: description.trim() || null,
      delivery_date: deliveryDate,
      total_value: parseFloat(totalValue),
      advance_payment: parseFloat(advancePayment || 0),
      status,
    };

    if (editingOrderId) {
      const success = await onUpdate(editingOrderId, payload);
      if (success !== false) cancelEditOrder();
    } else {
      const success = await onAdd(payload);
      if (success !== false) cancelEditOrder();
    }
  }

  async function toggleOrderStatus(order) {
    const nextStatus = order.status === "Finalizado" ? "Pendente" : "Finalizado";
    await onUpdate(order.id, { ...order, status: nextStatus });
  }

  const filteredOrders = useMemo(() => {
    let list = orders;
    if (filterStatus !== "Todos") {
      list = list.filter((o) => o.status === filterStatus);
    }
    return list;
  }, [orders, filterStatus]);

  function exportOrdersPDF() {
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Relatório de Encomendas - Loove Doceria", 14, 20);

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Gerado em: ${new Date().toLocaleDateString("pt-BR")}`, 14, 28);

    const dadosTabela = filteredOrders.map((o) => {
      const prodName = o.product || o.description || "Produto Geral";
      const q = o.qty || 1;
      const desc = o.description && o.product ? ` (${o.description})` : "";
      const restante = Number(o.total_value) - Number(o.advance_payment || 0);

      return [
        formatDatePt(o.delivery_date),
        o.client_name,
        `${q}x ${prodName}${desc}`,
        brl(o.total_value),
        brl(o.advance_payment),
        brl(restante),
        o.status,
      ];
    });

    doc.autoTable({
      startY: 36,
      head: [["Entrega", "Cliente", "Produto / Observações", "Total", "Sinal", "Falta", "Status"]],
      body: dadosTabela,
      theme: "grid",
      headStyles: { fillColor: [201, 92, 112] },
    });

    doc.save(`encomendas-${todayISO()}.pdf`);
  }

  return (
    <div>
      <SectionTitleWithBack 
        title="Encomendas"
        subtitle="Pedidos com data de entrega, sinal e status" 
        onBack={() => setView("dashboard")} 
        onAction={openCreateModal}
        actionLabel="Nova Encomenda"
      />

      {/* Modal de Cadastro/Edição de Encomenda */}
      <Modal
        isOpen={isModalOpen}
        onClose={cancelEditOrder}
        title={editingOrderId ? "Editar Encomenda" : "Nova Encomenda"}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr 110px", gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Nome do Cliente</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} placeholder="Ex: Maria Silva" value={clientName} onChange={(e) => setClientName(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Produto</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} placeholder="Ex: Bolo de Casamento 3kg" value={product} onChange={(e) => setProduct(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Quantidade</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Descrição / Observações Adicionais</div>
            <textarea
              style={{ ...inputStyle, width: "100%", boxSizing: "border-box", minHeight: 70, resize: "vertical", fontFamily: "inherit" }}
              placeholder="Ex: Recheio de ninho com morango, sem lactose, topo com nome 'Ana 15 anos'..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, alignItems: "end" }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Data de Entrega</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Valor Total (R$)</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" step="0.01" placeholder="0,00" value={totalValue} onChange={(e) => setTotalValue(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Sinal / Pago (R$)</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" step="0.01" placeholder="0,00" value={advancePayment} onChange={(e) => setAdvancePayment(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Status</div>
              <select style={{ ...inputStyle, width: "100%", boxSizing: "border-box", background: "#ffffff", cursor: "pointer" }} value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_ENCOMENDA.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <button style={primaryBtnStyle} onClick={submit}>
            {editingOrderId ? "Salvar Alterações" : "Salvar Encomenda"}
          </button>
        </div>
      </Modal>

      <div style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 22, boxShadow: "var(--shadow-sm)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>Lista de Encomendas ({filteredOrders.length})</div>
          
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <select style={{ ...inputStyle, width: 180, padding: "8px 12px" }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="Todos">Todos os Status</option>
              {STATUS_ENCOMENDA.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>

            {filteredOrders.length > 0 && (
              <button onClick={exportOrdersPDF} style={{ background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--line-strong)", whiteSpace: "nowrap", borderRadius: 10, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                <FileText size={15} /> Exportar PDF
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          {filteredOrders.length === 0 && (
            <div style={{ gridColumn: "span 2" }}>
              <EmptyState text="Nenhuma encomenda encontrada." />
            </div>
          )}
          {filteredOrders.map((o) => {
            const restante = Number(o.total_value) - Number(o.advance_payment || 0);
            const itemQty = o.qty || 1;
            const productName = o.product || o.description || "Produto Geral";
            const obsText = o.product && o.description ? o.description : (o.product ? "" : o.description);
            const isDone = o.status === "Finalizado";
            const isLate = !isDone && o.status !== "Entregue" && o.delivery_date && o.delivery_date < todayISO();

            const badgeStyles = {
              "Pendente": { bg: "var(--gold-soft)", color: "var(--gold)" },
              "Em Produção": { bg: "var(--brand-soft)", color: "var(--brand)" },
              "Entregue": { bg: "var(--ok-soft)", color: "var(--ok)" },
              "Finalizado": { bg: "var(--ok-soft)", color: "var(--ok)" },
            }[o.status] || { bg: "var(--line-soft)", color: "var(--muted)" };

            return (
              <div key={o.id} className="card-interactive" style={{ background: "#ffffff", border: isLate ? "1.5px solid var(--danger)" : isDone ? "1px solid var(--ok-line)" : "1px solid var(--line-soft)", borderRadius: 14, padding: "18px", display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{o.client_name}</div>
                    <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>Entrega: <span style={{ fontWeight: 600, color: isLate ? "var(--danger)" : "var(--ink)" }}>{formatDatePt(o.delivery_date)}</span></div>
                    {isLate && <span style={{ display: "inline-block", marginTop: 6, fontSize: 12, fontWeight: 700, padding: "3px 8px", borderRadius: 6, background: "var(--danger)", color: "#fff" }}>Atrasada</span>}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", borderRadius: 6, background: badgeStyles.bg, color: badgeStyles.color }}>
                    {o.status}
                  </span>
                </div>

                <div style={{ background: "var(--bg)", padding: "12px", borderRadius: 8, border: "1px solid var(--line)" }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
                    {itemQty > 1 ? `${itemQty}x ` : ""}{productName}
                  </div>
                  {obsText && (
                    <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4, whiteSpace: "pre-line" }}>
                      {obsText}
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    Total: <span style={{ fontWeight: 600, color: "var(--ink)" }}>{brl(o.total_value)}</span><br/>
                    Sinal: <span style={{ fontWeight: 600, color: "var(--ok)" }}>{brl(o.advance_payment)}</span><br/>
                    Restante: <span style={{ fontWeight: 600, color: restante > 0 ? "var(--danger)" : "var(--muted)" }}>{brl(restante)}</span>
                  </div>
                  
                  <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <button
                      className="btn-icone"
                      onClick={() => toggleOrderStatus(o)}
                      style={{
                        border: "none",
                        background: isDone ? "var(--ok-soft)" : "transparent",
                        cursor: "pointer",
                        padding: 10,
                        color: "var(--ok)",
                        borderRadius: 8,
                        display: "flex",
                        alignItems: "center",
                      }}
                      title={isDone ? "Marcar como Pendente" : "Marcar como Finalizado"}
                    >
                      {isDone ? <RotateCcw size={16} /> : <CheckCircle2 size={16} />}
                    </button>
                    <Acoes
                      titulo={`Encomenda de ${o.client_name}`}
                      acoes={[
                        { label: "Editar encomenda", icon: Pencil, color: "var(--brand)", onClick: () => startEditOrder(o) },
                        { label: "Excluir encomenda", icon: Trash2, color: "var(--danger)", onClick: () => requestDelete(`Encomenda de ${o.client_name}`, () => onRemove(o.id), "Excluir Encomenda") },
                      ]}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
