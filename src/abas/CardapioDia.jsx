import { useState, useEffect, useMemo } from "react";
import { Cookie, Plus, Minus, Check } from "lucide-react";
import { supabase } from "../supabaseClient";
import ProdutoIcone from "../ProdutoIcone";
import { brl, formatDatePt } from "../utils/formatacao";
import { addDaysISO, todayISO } from "../utils/datas";
import { splitPersonProduct } from "../utils/vendas";
import { inputStyle, primaryBtnStyle } from "../componentes/estilos";
import { Panel, SectionTitleWithBack } from "../componentes/ui";


// ─── MÓDULO: CARDÁPIO DO DIA ─────────────────────────────────────────────────
// Define quais produtos aparecem na página do QR em cada data.
// Sem cardápio na data, o QR mostra todos os produtos marcados "Aparece no QR".
// selected é um Map: product_id -> quantidade levada ("" = sem limite)
export function CardapioDia({ products, setView, addToast }) {
  const [date, setDate] = useState(todayISO());
  const [selected, setSelected] = useState(new Map());
  const [savedMap, setSavedMap] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [vendidos, setVendidos] = useState({}); // nome do produto (minúsculo) -> qtd vendida na data
  const [loadingVendidos, setLoadingVendidos] = useState(false);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    supabase
      .from("daily_menu")
      .select("product_id, qty")
      .eq("menu_date", date)
      .then(({ data, error }) => {
        if (cancel) return;
        if (error) addToast("Erro ao carregar o cardápio: " + error.message, "error");
        const map = new Map((data || []).map((r) => [r.product_id, r.qty == null ? "" : String(r.qty)]));
        setSelected(new Map(map));
        setSavedMap(map);
        setLoading(false);
      });
    carregarVendidos();
    return () => {
      cancel = true;
    };
  }, [date]);

  // Soma o que já saiu de cada produto na data (QR, Vendas Empresa e balcão)
  async function carregarVendidos() {
    setLoadingVendidos(true);
    const { data } = await supabase.from("sales").select("product_name, qty").eq("date", date).limit(5000);
    const map = {};
    (data || []).forEach((s) => {
      const nome = (s.product_name || "").includes("—") ? splitPersonProduct(s.product_name).product : s.product_name || "";
      const k = nome.trim().toLowerCase();
      map[k] = (map[k] || 0) + Number(s.qty || 0);
    });
    setVendidos(map);
    setLoadingVendidos(false);
  }

  const changed =
    selected.size !== savedMap.size || [...selected].some(([id, q]) => !savedMap.has(id) || savedMap.get(id) !== q);

  function toggle(id) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, "");
      return next;
    });
  }

  function setQty(id, value) {
    const clean = String(value).replace(/\D/g, "").slice(0, 4);
    setSelected((prev) => new Map(prev).set(id, clean));
  }

  function stepQty(id, delta) {
    setSelected((prev) => {
      const atual = prev.get(id);
      const base = atual === "" || atual == null ? 0 : parseInt(atual, 10);
      const novo = Math.max(0, base + delta);
      return new Map(prev).set(id, String(novo));
    });
  }

  async function repetirUltimo() {
    const { data, error } = await supabase
      .from("daily_menu")
      .select("menu_date, product_id, qty")
      .lt("menu_date", date)
      .order("menu_date", { ascending: false })
      .limit(200);
    if (error || !data || data.length === 0) {
      addToast("Ainda não há um cardápio anterior para repetir.", "error");
      return;
    }
    const ultimaData = data[0].menu_date;
    setSelected(new Map(data.filter((r) => r.menu_date === ultimaData).map((r) => [r.product_id, r.qty == null ? "" : String(r.qty)])));
    addToast(`Copiado o cardápio de ${formatDatePt(ultimaData)}. Confira e salve.`);
  }

  async function salvar() {
    setSaving(true);
    const { error: delErr } = await supabase.from("daily_menu").delete().eq("menu_date", date);
    let error = delErr;
    if (!error && selected.size > 0) {
      const rows = [...selected].map(([product_id, q]) => ({ menu_date: date, product_id, qty: q === "" ? null : parseInt(q, 10) }));
      ({ error } = await supabase.from("daily_menu").insert(rows));
    }
    setSaving(false);
    if (error) {
      addToast("Erro ao salvar o cardápio: " + error.message, "error");
      return;
    }
    setSavedMap(new Map(selected));
    addToast(selected.size ? `Cardápio salvo: ${selected.size} produto(s) no QR.` : "Cardápio limpo: o QR volta a mostrar todos os produtos.");
  }

  // Quanto dá se vender tudo o que foi levado (só produtos com quantidade preenchida)
  const totais = useMemo(() => {
    let potencial = 0, itens = 0, vendido = 0, semLimite = 0;
    selected.forEach((q, id) => {
      const p = products.find((x) => x.id === id);
      if (!p) return;
      if (q === "") {
        semLimite += 1;
        return;
      }
      const levou = parseInt(q, 10) || 0;
      const saiu = Math.min(levou, vendidos[(p.name || "").trim().toLowerCase()] || 0);
      potencial += levou * Number(p.price || 0);
      vendido += saiu * Number(p.price || 0);
      itens += levou;
    });
    return { potencial, itens, vendido, semLimite };
  }, [selected, products, vendidos]);

  const isToday = date === todayISO();
  const dateLabel = isToday ? "hoje" : date === addDaysISO(todayISO(), 1) ? "amanhã" : formatDatePt(date);
  const grupos = useMemo(() => {
    const g = {};
    products.forEach((p) => {
      const cat = p.category || "Outros";
      (g[cat] = g[cat] || []).push(p);
    });
    const ordem = ["Salgados", "Doces", "Bolos", "Bebidas", "Outros"];
    const pos = (c) => (ordem.indexOf(c) === -1 ? 99 : ordem.indexOf(c));
    return Object.entries(g).sort((a, b) => pos(a[0]) - pos(b[0]));
  }, [products]);

  const qrPadrao = products.filter((p) => p.show_in_qr !== false).length;
  const chipBtn = (active) => ({
    padding: "8px 14px",
    borderRadius: 10,
    border: active ? "1.5px solid var(--brand)" : "1px solid var(--line)",
    background: active ? "var(--brand-soft)" : "var(--surface)",
    color: active ? "var(--brand)" : "var(--ink-2)",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
  });

  return (
    <div>
      <SectionTitleWithBack
        title="Cardápio do dia"
        subtitle="Marque o que você levou: só isso aparece no QR Code"
        onBack={() => setView("dashboard")}
      />

      <Panel style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button style={chipBtn(isToday)} onClick={() => setDate(todayISO())}>Hoje</button>
            <button style={chipBtn(date === addDaysISO(todayISO(), 1))} onClick={() => setDate(addDaysISO(todayISO(), 1))}>Amanhã</button>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ ...inputStyle, padding: "8px 12px" }} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={chipBtn(false)} onClick={repetirUltimo}>Repetir o último</button>
            <button style={chipBtn(false)} onClick={() => setSelected((prev) => new Map(products.map((p) => [p.id, prev.has(p.id) ? prev.get(p.id) : ""])))}>Marcar todos</button>
            <button style={chipBtn(false)} onClick={() => setSelected(new Map())}>Limpar</button>
            <button style={chipBtn(false)} onClick={carregarVendidos} disabled={loadingVendidos} title="Buscar de novo o que já foi vendido nesta data">
              {loadingVendidos ? "Atualizando..." : "Atualizar vendidos"}
            </button>
          </div>
        </div>
        <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 12, background: selected.size ? "var(--ok-soft)" : "var(--gold-soft)", color: selected.size ? "var(--ok)" : "var(--gold)", fontSize: 13.5, fontWeight: 600 }}>
          {loading
            ? "Carregando..."
            : selected.size
            ? `No QR de ${dateLabel} vão aparecer ${selected.size} produto(s).`
            : `Sem cardápio para ${dateLabel}: o QR mostra todos os ${qrPadrao} produtos marcados como "Aparece no QR".`}
          {changed && !loading && <span style={{ color: "var(--danger)", marginLeft: 8 }}>• Alterações não salvas</span>}
        </div>
        {selected.size > 0 && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
            Coloque quantos você levou de cada produto. Quando acabar, o QR mostra "Esgotado" e não deixa registrar mais. Deixe em branco para não ter limite.
          </div>
        )}
      </Panel>

      {grupos.map(([cat, lista]) => (
        <div key={cat} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.8px", margin: "0 2px 8px" }}>{cat}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10 }} className="cardapio-grid">
            {lista.map((p) => {
              const on = selected.has(p.id);
              const q = on ? selected.get(p.id) : "";
              const levou = q === "" ? null : parseInt(q, 10);
              const saiu = vendidos[(p.name || "").trim().toLowerCase()] || 0;
              const sobra = levou == null ? null : Math.max(0, levou - saiu);
              return (
                <div
                  key={p.id}
                  onClick={() => toggle(p.id)}
                  role="button"
                  style={{
                    textAlign: "left",
                    background: on ? "var(--brand-soft)" : "var(--surface)",
                    border: on ? "2px solid var(--brand)" : "1px solid var(--line-soft)",
                    borderRadius: 16,
                    padding: on ? "13px 14px" : "14px 15px",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    minWidth: 0,
                    boxShadow: "var(--shadow-sm)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <div style={{ width: 24, height: 24, borderRadius: 8, border: on ? "none" : "1.5px solid var(--line-strong)", background: on ? "var(--brand)" : "#fff", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    {on && <Check size={15} strokeWidth={3} />}
                  </div>
                  <div style={{ width: 52, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <ProdutoIcone name={p.name} size={52} fallback={<Cookie size={26} color="var(--muted-2)" />} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)", lineHeight: 1.3, overflowWrap: "anywhere" }}>{p.name}</div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{brl(p.price)}</div>
                  </div>
                  </div>
                  {on && (
                    <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", flexDirection: "column", gap: 6, cursor: "default" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-2)", flex: 1 }}>Levei</span>
                        <button onClick={() => stepQty(p.id, -1)} className="btn-icone" style={qtyBtnStyle} aria-label="Diminuir"><Minus size={14} /></button>
                        <input
                          value={q}
                          onChange={(e) => setQty(p.id, e.target.value)}
                          inputMode="numeric"
                          placeholder="∞"
                          aria-label={`Quantidade de ${p.name}`}
                          style={{ width: 46, textAlign: "center", border: "1px solid var(--line)", borderRadius: 8, padding: "6px 4px", fontSize: 14, fontWeight: 700, background: "#fff", color: "var(--ink)" }}
                        />
                        <button onClick={() => stepQty(p.id, 1)} className="btn-icone" style={qtyBtnStyle} aria-label="Aumentar"><Plus size={14} /></button>
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: sobra === 0 ? "var(--danger)" : "var(--muted)" }}>
                        {levou == null
                          ? `Sem limite · vendidos ${saiu}`
                          : sobra === 0
                          ? `Esgotado · vendidos ${saiu} de ${levou}`
                          : `Vendidos ${saiu} · sobram ${sobra}`}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div style={{ position: changed || totais.itens > 0 ? "sticky" : "static", bottom: 16, display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
        {totais.itens > 0 && (
          <div style={{ flex: 1, minWidth: 240, background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 14, padding: "10px 16px", boxShadow: "var(--shadow-md)", display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Se vender tudo</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: "var(--ok)" }}>{brl(totais.potencial)}</div>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
              {totais.itens} {totais.itens === 1 ? "unidade" : "unidades"} levadas
              {totais.vendido > 0 && <> · já vendido <b style={{ color: "var(--ink)" }}>{brl(totais.vendido)}</b></>}
              {totais.semLimite > 0 && <div>{totais.semLimite} produto(s) sem quantidade não entram na conta</div>}
            </div>
          </div>
        )}
        <button
          onClick={salvar}
          disabled={saving || loading || !changed}
          style={{ ...primaryBtnStyle, padding: "14px 26px", marginTop: 0, opacity: saving || loading || !changed ? 0.55 : 1, cursor: changed ? "pointer" : "default" }}
        >
          {saving ? "Salvando..." : `Salvar cardápio de ${dateLabel}`}
        </button>
      </div>
    </div>
  );
}

export const qtyBtnStyle = {
  width: 36,
  height: 36,
  borderRadius: 8,
  border: "1px solid var(--brand-line)",
  background: "#fff",
  color: "var(--brand)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  padding: 0,
};
