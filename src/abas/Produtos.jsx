import { useState } from "react";
import { brl } from "../utils/formatacao";
import { inputStyle, primaryBtnStyle } from "../componentes/estilos";
import { EmptyState, ListRow, Modal, SectionTitleWithBack } from "../componentes/ui";


export const CATEGORIAS_PRODUTO = ["Doces", "Bolos", "Salgados", "Bebidas", "Outros"];

// ─── MÓDULO: PRODUTOS ──────────────────────────────────────────────────────────
export function Produtos({ products, ingredients, onAdd, onUpdate, onRemove, requestDelete, setView }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState(CATEGORIAS_PRODUTO[0]);
  const [linkedIngredient, setLinkedIngredient] = useState("");
  const [showInQr, setShowInQr] = useState(true);

  function openCreateModal() {
    cancelEditProduct();
    setIsModalOpen(true);
  }

  function startEditProduct(product) {
    setEditingProductId(product.id);
    setName(product.name);
    setPrice(product.price);
    setCategory(product.category);
    setLinkedIngredient(product.linked_ingredient || "");
    setShowInQr(product.show_in_qr !== false);
    setIsModalOpen(true);
  }

  function cancelEditProduct() {
    setEditingProductId(null);
    setName("");
    setPrice("");
    setCategory(CATEGORIAS_PRODUTO[0]);
    setLinkedIngredient("");
    setShowInQr(true);
    setIsModalOpen(false);
  }

  async function submit() {
    if (!name || !price) return;

    const payload = {
      name: name.trim(),
      price: parseFloat(price),
      category,
      linked_ingredient: linkedIngredient || null,
      show_in_qr: showInQr,
    };

    if (editingProductId) {
      const success = await onUpdate(editingProductId, payload);
      if (success !== false) cancelEditProduct();
    } else {
      const success = await onAdd(payload);
      if (success !== false) cancelEditProduct();
    }
  }

  return (
    <div>
      <SectionTitleWithBack 
        title="Produtos"
        subtitle="Cardápio com preços usados nas vendas"
        onBack={() => setView("dashboard")} 
        onAction={openCreateModal}
        actionLabel="Novo Produto"
      />

      {/* Modal de Cadastro/Edição de Produto */}
      <Modal
        isOpen={isModalOpen}
        onClose={cancelEditProduct}
        title={editingProductId ? "Editar Produto" : "Cadastrar Novo Produto"}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Nome do Doce / Produto</div>
            <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} placeholder="Ex: Bolo de Chocolate" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Preço (R$)</div>
              <input style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} type="number" step="0.01" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Categoria</div>
              <select style={{ ...inputStyle, width: "100%", boxSizing: "border-box", background: "#ffffff", cursor: "pointer" }} value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIAS_PRODUTO.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Vincular Insumo Principal (Opcional)</div>
            <select style={{ ...inputStyle, width: "100%", boxSizing: "border-box", background: "#ffffff", cursor: "pointer" }} value={linkedIngredient} onChange={(e) => setLinkedIngredient(e.target.value)}>
              <option value="">Nenhum ingrediente vinculado</option>
              {ingredients.map((ing) => (
                <option key={ing.id} value={ing.name}>{ing.name}</option>
              ))}
            </select>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--brand-soft)", borderRadius: 12, padding: "12px 14px", cursor: "pointer", fontSize: 14, color: "var(--ink)", fontWeight: 600 }}>
            <input type="checkbox" checked={showInQr} onChange={(e) => setShowInQr(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--brand)" }} />
            Aparece na página do QR Code (autoatendimento)
          </label>

          <button style={{ ...primaryBtnStyle }} onClick={submit}>
            {editingProductId ? "Salvar Alterações" : "Salvar Produto"}
          </button>
        </div>
      </Modal>

      <div style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 22, boxShadow: "var(--shadow-sm)" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", marginBottom: 16 }}>Produtos Cadastrados ({products.length})</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          {products.length === 0 && <div style={{ gridColumn: "span 2" }}><EmptyState text="Nenhum produto cadastrado ainda." /></div>}
          {products.map((p) => (
            <ListRow
              key={p.id}
              title={p.name}
              subtitle={`${p.category}${p.linked_ingredient ? ` · Insumo: ${p.linked_ingredient}` : ""}${p.show_in_qr === false ? " · Fora do QR" : " · No QR"}`}
              value={brl(p.price)}
              onEdit={() => startEditProduct(p)}
              onDelete={() => requestDelete(p.name, () => onRemove(p.id), "Excluir Produto")}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
