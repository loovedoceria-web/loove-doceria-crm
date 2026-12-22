import { useState, useEffect, useMemo } from "react";
import {
  ShoppingCart,
  Receipt,
  TrendingUp,
  Star,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { supabase } from "../supabaseClient";
import { brl, formatDatePt } from "../utils/formatacao";
import { addDaysISO, todayISO } from "../utils/datas";
import { isEmpresaSale } from "../utils/vendas";
import { HEX } from "../utils/cores";
import { Card, EmptyState, Panel } from "../componentes/ui";


export function Dashboard({ dataFormatada, metrics, sales, orders, products, setView }) {
  // invert = true para gastos (subir é ruim)
  function getComparison(val, refText, invert = false) {
    if (val === null || val === undefined) return { text: `Sem base de comparação ${refText}`, color: "var(--muted-2)", icon: null };
    if (Math.abs(val) < 0.05) return { text: `Igual ${refText}`, color: "var(--muted)", icon: null };
    const isUp = val > 0;
    const good = invert ? !isUp : isUp;
    const color = good ? "var(--ok)" : "var(--danger)";
    return {
      text: `${Math.abs(val).toFixed(1)}% ${refText}`,
      color,
      icon: isUp ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />,
    };
  }

  const today = todayISO();
  const proximasEncomendas = (orders || [])
    .filter((o) => o.status !== "Finalizado" && o.status !== "Entregue" && o.delivery_date >= addDaysISO(today, -1))
    .slice(0, 4);
  const topDevedores = metrics.devedores.slice(0, 6);

  const quickBtn = (primary) => ({
    background: primary ? "var(--brand)" : "var(--surface)",
    color: primary ? "#ffffff" : "var(--ink)",
    border: primary ? "none" : "1px solid var(--line)",
    borderRadius: 12,
    padding: "11px 16px",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    boxShadow: primary ? "0 8px 18px -8px rgba(179,70,91,0.7)" : "none",
  });

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 26, gap: 16 }}>
        <div>
          <div style={{ color: "var(--muted)", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{dataFormatada.charAt(0).toUpperCase() + dataFormatada.slice(1)}</div>
          <h1 style={{ fontSize: 34, color: "var(--ink)", margin: 0 }}>Olá! Aqui está o resumo da Loove</h1>
        </div>

        <div className="page-header-actions" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={() => setView("empresa")} style={quickBtn(true)}>
            <Plus size={15} /> Venda Empresa
          </button>
          <button onClick={() => setView("vendas")} style={quickBtn(false)}>
            <Plus size={15} /> Venda Balcão
          </button>
          <button onClick={() => setView("gastos")} style={quickBtn(false)}>
            <Plus size={15} /> Gasto
          </button>
        </div>
      </div>

      <div className="stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 20 }}>
        <Card
          highlight
          largo
          label="A receber (Empresa)"
          value={brl(metrics.aReceberTotal)}
          subValue={`Ciclo atual ${brl(metrics.aReceberCiclo)} · Anteriores ${brl(metrics.aReceberAnteriores)}`}
          icon={<Wallet size={18} color="#ffffff" />}
          onClick={() => setView("empresa")}
          tooltip="Tudo que está pendente nas Vendas Empresa, de todos os ciclos"
        />
        <Card
          label={`Faturamento · ${metrics.monthLabel}`}
          value={brl(metrics.faturamentoMes)}
          subValue={`Empresa ${brl(metrics.faturamentoEmpresaMes)} · Balcão ${brl(metrics.faturamentoMes - metrics.faturamentoEmpresaMes)}`}
          icon={<TrendingUp size={18} color="var(--brand)" />}
          iconBg="var(--brand-soft)"
          comparison={getComparison(metrics.variacaoFaturamento, "vs mesmo período do mês passado")}
        />
        <Card
          label="Vendas hoje"
          value={brl(metrics.vendasHoje)}
          subValue={metrics.vendasHoje > 0 ? `Empresa ${brl(metrics.vendasHojeEmpresa)} · Balcão ${brl(metrics.vendasHoje - metrics.vendasHojeEmpresa)}` : "Nenhuma venda lançada hoje"}
          icon={<ShoppingCart size={18} color="var(--cocoa)" />}
          iconBg="var(--cocoa-soft)"
          comparison={getComparison(metrics.variacaoHoje, "vs ontem")}
        />
        <Card
          label="Lucro do mês"
          value={brl(metrics.lucroMes)}
          valueColor={metrics.lucroMes < 0 ? "var(--danger)" : "var(--ok)"}
          subValue={metrics.gastosMes > 0 ? `Faturamento − gastos` : "Sem gastos lançados no mês"}
          icon={<TrendingUp size={18} color="var(--ok)" />}
          iconBg="var(--ok-soft)"
          comparison={metrics.gastosMes > 0 ? getComparison(metrics.variacaoLucro, "vs mês passado") : null}
        />
        <Card
          label="Gastos do mês"
          value={brl(metrics.gastosMes)}
          icon={<Receipt size={18} color="var(--danger)" />}
          iconBg="var(--danger-soft)"
          comparison={getComparison(metrics.variacaoGastos, "vs mesmo período do mês passado", true)}
          onClick={() => setView("gastos")}
        />
        <Card
          largo
          label="Mais vendido do mês"
          value={metrics.maisVendidoNome}
          subValue={metrics.maisVendidoQtd}
          tooltip={metrics.maisVendidoNome}
          icon={<Star size={18} color="var(--gold)" />}
          iconBg="var(--gold-soft)"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.7fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <SalesChart sales={sales} />
          <Panel
            title="Próximas encomendas"
            action={
              <button onClick={() => setView("encomendas")} style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
                Ver todas →
              </button>
            }
          >
            {proximasEncomendas.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--muted)" }}>Nenhuma encomenda pendente.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {proximasEncomendas.map((o) => {
                  const isToday = o.delivery_date === today;
                  const isLate = o.delivery_date < today;
                  return (
                    <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ width: 46, textAlign: "center", borderRadius: 10, padding: "5px 0", background: isLate ? "var(--danger-soft)" : isToday ? "var(--brand-soft)" : "var(--line-soft)", color: isLate ? "var(--danger)" : isToday ? "var(--brand)" : "var(--ink-2)", flexShrink: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.1 }}>{o.delivery_date.slice(8, 10)}</div>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>
                          {new Date(o.delivery_date + "T12:00:00").toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}
                        </div>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.client_name}{isLate && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: "var(--danger)" }}>Atrasada</span>}</div>
                        <div style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {(o.qty || 1) > 1 ? `${o.qty}x ` : ""}{o.product || o.description} · {o.status}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <CardapioHojeResumo products={products || []} setView={setView} />
          <Panel
            title="Quem está devendo"
            subtitle={metrics.devedores.length ? `${metrics.devedores.length} pessoa(s) com valores em aberto` : "Ninguém devendo. Tudo em dia!"}
            action={
              metrics.devedores.length > 0 && (
                <button onClick={() => setView("empresa")} style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
                  Ver tudo →
                </button>
              )
            }
          >
            {topDevedores.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--muted)" }}>Quando alguém comprar no fiado, aparece aqui.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {topDevedores.map((d, i) => (
                  <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderTop: i === 0 ? "none" : "1px solid var(--line-soft)" }}>
                    <div style={{ width: 32, height: 32, borderRadius: 10, background: "var(--brand-soft)", color: "var(--brand)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>
                      {d.name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.name}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{d.count} compra(s) · desde {formatDatePt(d.oldest)}</div>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--danger)" }}>{brl(d.total)}</div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function SalesChart({ sales }) {
  const [range, setRange] = useState(14);

  const data = useMemo(() => {
    const today = todayISO();
    const days = [];
    for (let i = range - 1; i >= 0; i--) {
      const iso = addDaysISO(today, -i);
      const [y, m, d] = iso.split("-");
      const doDia = sales.filter((s) => s.date === iso);
      days.push({
        iso,
        label: `${d}/${m}`,
        Empresa: doDia.filter(isEmpresaSale).reduce((sum, s) => sum + Number(s.total), 0),
        "Balcão": doDia.filter((s) => !isEmpresaSale(s)).reduce((sum, s) => sum + Number(s.total), 0),
      });
    }
    return days;
  }, [sales, range]);

  const total = data.reduce((acc, d) => acc + d.Empresa + d["Balcão"], 0);
  const hasData = total > 0;

  return (
    <Panel
      title={`Vendas dos últimos ${range} dias`}
      subtitle={hasData ? `Total no período: ${brl(total)}` : null}
      action={
        <div style={{ display: "flex", background: "var(--line-soft)", padding: 3, borderRadius: 10 }}>
          {[7, 14, 30].map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                border: "none",
                background: range === r ? "var(--surface)" : "transparent",
                color: range === r ? "var(--brand)" : "var(--muted)",
                boxShadow: range === r ? "var(--shadow-sm)" : "none",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {r} dias
            </button>
          ))}
        </div>
      }
    >
      {!hasData ? (
        <EmptyState text={`Sem vendas registradas nos últimos ${range} dias.`} />
      ) : (
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 10, right: 6, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={HEX.line} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: HEX.muted }} axisLine={{ stroke: HEX.line }} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11, fill: HEX.muted }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
              <Tooltip formatter={(v) => brl(v)} cursor={{ fill: "rgba(179,70,91,0.06)" }} contentStyle={{ borderRadius: 12, border: `1px solid ${HEX.brandSoft}`, fontSize: 13 }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Empresa" stackId="v" fill={HEX.brand} maxBarSize={34} />
              <Bar dataKey="Balcão" stackId="v" fill={HEX.cocoa} radius={[6, 6, 0, 0]} maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

// Resumo do cardápio de hoje para o Dashboard
export function CardapioHojeResumo({ products, setView }) {
  const [ids, setIds] = useState(null);
  useEffect(() => {
    supabase
      .from("daily_menu")
      .select("product_id")
      .eq("menu_date", todayISO())
      .then(({ data }) => setIds((data || []).map((r) => r.product_id)));
  }, []);
  const nomes = (ids || []).map((id) => (products.find((p) => p.id === id) || {}).name).filter(Boolean);
  return (
    <Panel
      title="Cardápio de hoje no QR"
      subtitle={ids === null ? "Carregando..." : nomes.length ? `${nomes.length} produto(s) aparecendo para os clientes` : "Nada marcado: o QR mostra todos os produtos"}
      action={
        <button onClick={() => setView("cardapio")} style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
          {nomes.length ? "Editar →" : "Montar →"}
        </button>
      }
    >
      {nomes.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {nomes.map((n) => (
            <span key={n} style={{ fontSize: 12.5, fontWeight: 600, background: "var(--brand-soft)", color: "var(--brand)", borderRadius: 999, padding: "4px 10px" }}>{n}</span>
          ))}
        </div>
      )}
    </Panel>
  );
}
