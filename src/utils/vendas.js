export const PAGAMENTO_EMPRESA = "Empresa (Fiado)";
export const isEmpresaSale = (s) => s.payment === PAGAMENTO_EMPRESA;

// Separa "Pessoa — Produto" (formato usado nas Vendas Empresa)
export function splitPersonProduct(fullString) {
  if (!fullString) return { person: "Desconhecido", product: "Item Geral" };
  const parts = fullString.split("—").map((p) => p.trim());
  if (parts.length >= 2) return { person: parts[0], product: parts.slice(1).join(" — ") };
  return { person: parts[0], product: "Venda Empresa" };
}

// Nome da pessoa normalizado, para "bruno" e "Bruno " contarem como a mesma pessoa
export function personKey(name) {
  return (name || "").trim().replace(/\s+/g, " ").toLowerCase();
}
