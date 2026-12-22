import { useState, useEffect, useMemo } from "react";
import {
  Star,
  Trash2,
  Loader2,
  Check,
  Lightbulb,
  MailOpen,
  Mail as MailClosed,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { formatPhone } from "../utils/formatacao";
import { iconBtnStyle } from "../componentes/estilos";
import { Card, EmptyState, Panel } from "../componentes/ui";


// ─── SUGESTÕES & AVALIAÇÕES (privado: chegam da página do QR, só a equipe vê) ───
export function Estrelas({ nota, size = 15 }) {
  return (
    <span style={{ display: "inline-flex", gap: 1 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} strokeWidth={1.8} color={n <= nota ? "#e7a93b" : "#d9c9cc"} fill={n <= nota ? "#f3bd4f" : "none"} />
      ))}
    </span>
  );
}

export function Feedbacks({ addToast, requestDelete, onUnreadChange }) {
  const [itens, setItens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("todas");

  useEffect(() => {
    carregar();
    const channel = supabase
      .channel("feedback-tela")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "feedback" }, (payload) => {
        const f = payload.new;
        if (f && f.id) setItens((prev) => (prev.some((x) => x.id === f.id) ? prev : [f, ...prev]));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!loading) onUnreadChange(itens.filter((i) => !i.read).length);
  }, [itens, loading]);

  async function carregar() {
    setLoading(true);
    const { data, error } = await supabase.from("feedback").select("*").order("created_at", { ascending: false }).limit(1000);
    if (error) addToast("Erro ao carregar mensagens: " + error.message, "error");
    setItens(data || []);
    setLoading(false);
  }

  async function marcarLida(item, read) {
    setItens((prev) => prev.map((x) => (x.id === item.id ? { ...x, read } : x)));
    const { error } = await supabase.from("feedback").update({ read }).eq("id", item.id);
    if (error) {
      addToast("Não foi possível atualizar: " + error.message, "error");
      setItens((prev) => prev.map((x) => (x.id === item.id ? { ...x, read: item.read } : x)));
    }
  }

  async function marcarTodasLidas() {
    const ids = itens.filter((i) => !i.read).map((i) => i.id);
    if (!ids.length) return;
    const { error } = await supabase.from("feedback").update({ read: true }).in("id", ids);
    if (error) return addToast("Não foi possível atualizar: " + error.message, "error");
    setItens((prev) => prev.map((x) => ({ ...x, read: true })));
    addToast("Tudo marcado como lido.");
  }

  function excluir(item) {
    requestDelete(
      item.kind === "avaliacao" ? `Avaliação de ${item.customer_name || "cliente"}` : `Sugestão de ${item.customer_name || "cliente"}`,
      async () => {
        const { error } = await supabase.from("feedback").delete().eq("id", item.id);
        if (error) return addToast("Erro ao excluir: " + error.message, "error");
        setItens((prev) => prev.filter((x) => x.id !== item.id));
        addToast("Mensagem excluída.");
      },
      "Excluir mensagem"
    );
  }

  const avaliacoes = itens.filter((i) => i.kind === "avaliacao" && i.rating);
  const media = avaliacoes.length ? avaliacoes.reduce((a, i) => a + i.rating, 0) / avaliacoes.length : 0;
  const naoLidas = itens.filter((i) => !i.read).length;

  // Média por produto (só os que têm avaliação com produto escolhido)
  const porProduto = useMemo(() => {
    const m = {};
    avaliacoes.forEach((i) => {
      if (!i.product_name) return;
      const k = i.product_name;
      (m[k] = m[k] || { soma: 0, n: 0 }).soma += i.rating;
      m[k].n += 1;
    });
    return Object.entries(m)
      .map(([nome, v]) => ({ nome, media: v.soma / v.n, n: v.n }))
      .sort((a, b) => b.n - a.n || b.media - a.media);
  }, [itens]);

  const lista = itens.filter((i) =>
    filtro === "naolidas" ? !i.read : filtro === "sugestoes" ? i.kind === "sugestao" : filtro === "avaliacoes" ? i.kind === "avaliacao" : true
  );

  const filtros = [
    ["todas", `Todas (${itens.length})`],
    ["naolidas", `Não lidas (${naoLidas})`],
    ["avaliacoes", `Avaliações (${itens.filter((i) => i.kind === "avaliacao").length})`],
    ["sugestoes", `Sugestões (${itens.filter((i) => i.kind === "sugestao").length})`],
  ];

  function quando(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString("pt-BR") + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: 28, margin: 0, color: "var(--ink)" }}>Sugestões & Avaliações</h1>
          <div style={{ fontSize: 14, color: "var(--muted)", marginTop: 4 }}>
            Mensagens que os clientes mandam pela página do QR. <b>Só vocês veem</b>, nada fica público.
          </div>
        </div>
        {naoLidas > 0 && (
          <button onClick={marcarTodasLidas} style={{ border: "1px solid var(--brand-line)", background: "var(--brand-soft)", color: "var(--brand)", borderRadius: 12, padding: "10px 14px", fontWeight: 700, fontSize: 13.5, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <Check size={16} /> Marcar todas como lidas
          </button>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12, marginBottom: 18 }}>
        <Card label="Nota média" value={avaliacoes.length ? media.toFixed(1).replace(".", ",") : "—"} subValue={avaliacoes.length ? `${avaliacoes.length} avaliação${avaliacoes.length > 1 ? "ões" : ""}` : "Nenhuma avaliação ainda"} icon={<Star size={18} />} iconBg="var(--gold-soft)" />
        <Card label="Sugestões" value={String(itens.filter((i) => i.kind === "sugestao").length)} subValue="Ideias de melhoria" icon={<Lightbulb size={18} />} iconBg="var(--brand-soft)" />
        <Card label="Não lidas" value={String(naoLidas)} subValue={naoLidas ? "Aguardando leitura" : "Tudo em dia"} icon={<MailClosed size={18} />} iconBg="var(--brand-soft)" highlight={naoLidas > 0} />
      </div>

      {porProduto.length > 0 && (
        <Panel title="Nota por produto" subtitle="Média das avaliações em que o cliente escolheu o produto" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {porProduto.map((p) => (
              <div key={p.nome} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
                <span style={{ fontWeight: 600, color: "var(--ink)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.nome.charAt(0).toUpperCase() + p.nome.slice(1)}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <Estrelas nota={Math.round(p.media)} size={14} />
                  <b>{p.media.toFixed(1).replace(".", ",")}</b>
                  <span style={{ color: "var(--muted)", fontSize: 12.5 }}>({p.n})</span>
                </span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {filtros.map(([k, label]) => (
          <button key={k} onClick={() => setFiltro(k)} style={{ border: filtro === k ? "1.5px solid var(--brand)" : "1px solid var(--line)", background: filtro === k ? "var(--brand-soft)" : "var(--surface)", color: filtro === k ? "var(--brand)" : "var(--ink-2)", borderRadius: 999, padding: "7px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: 40, color: "var(--muted)" }}><Loader2 size={22} className="spin" /></div>
      ) : lista.length === 0 ? (
        <EmptyState text={itens.length ? "Nada neste filtro." : "Ainda não chegou nenhuma sugestão ou avaliação. Quando alguém mandar pelo QR, aparece aqui na hora."} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {lista.map((i) => (
            <div key={i.id} style={{ background: i.read ? "var(--surface)" : "#fffafa", border: i.read ? "1px solid var(--line-soft)" : "1.5px solid var(--brand-line)", borderRadius: 16, padding: "14px 16px", display: "flex", gap: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: i.kind === "avaliacao" ? "var(--gold-soft)" : "var(--brand-soft)", color: i.kind === "avaliacao" ? "var(--gold)" : "var(--brand)" }}>
                {i.kind === "avaliacao" ? <Star size={18} /> : <Lightbulb size={18} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, color: "var(--ink)" }}>{i.customer_name || "Cliente"}</span>
                  {!i.read && <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.4px", padding: "2px 6px", borderRadius: 6, background: "var(--brand)", color: "#fff" }}>NOVA</span>}
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)" }}>{i.kind === "avaliacao" ? "Avaliação" : "Sugestão"}</span>
                  {i.kind === "avaliacao" && i.rating && <Estrelas nota={i.rating} />}
                </div>
                <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 2 }}>
                  {quando(i.created_at)}
                  {i.product_name ? <> · sobre <b>{i.product_name}</b></> : i.kind === "avaliacao" ? " · a Loove em geral" : ""}
                  {i.customer_phone && (
                    <>
                      {" · "}
                      <a href={`https://wa.me/55${i.customer_phone}`} target="_blank" rel="noreferrer" style={{ color: "var(--brand)", fontWeight: 600, textDecoration: "none" }}>
                        {formatPhone(i.customer_phone)}
                      </a>
                    </>
                  )}
                </div>
                {i.message ? (
                  <div style={{ fontSize: 14.5, color: "var(--ink)", marginTop: 8, whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.5 }}>{i.message}</div>
                ) : (
                  <div style={{ fontSize: 13, color: "var(--muted-2)", marginTop: 8, fontStyle: "italic" }}>Só deu a nota, sem comentário.</div>
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, flexShrink: 0 }}>
                <button onClick={() => marcarLida(i, !i.read)} className="btn-icone" style={iconBtnStyle("var(--brand)")} title={i.read ? "Marcar como não lida" : "Marcar como lida"}>
                  {i.read ? <MailClosed size={16} /> : <MailOpen size={16} />}
                </button>
                <button onClick={() => excluir(i)} className="btn-icone" style={iconBtnStyle("var(--muted-2)")} title="Excluir">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
