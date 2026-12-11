// ─────────────────────────────────────────────────────────────────────────────
// Página pública do QR Code (/pedido)
// A pessoa se identifica pelo telefone, escolhe o que pegou e confirma.
// A compra cai direto nas Vendas Empresa do CRM (fiado, status Pendente).
// Tudo passa por funções protegidas no Supabase (qr_*): a página não lê nem
// grava tabelas diretamente e o preço sempre vem do cadastro de produtos.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Check, ArrowLeft, Loader2, ReceiptText, LogOut, Copy, QrCode, NotebookPen, MessageSquareHeart, Star, Lightbulb, ChevronRight } from "lucide-react";
import QRCode from "qrcode";
import { supabase } from "./supabaseClient";
import { buildPixPayload, copyText } from "./pix";
import ProdutoIcone from "./ProdutoIcone";

const STORAGE_KEY = "loove_qr_cliente";

const ERROS = {
  telefone_invalido: "Confira o número: DDD + telefone (10 ou 11 dígitos).",
  nome_completo: "Digite seu nome completo (nome e sobrenome).",
  cliente_nao_encontrado: "Não encontramos seu cadastro. Entre de novo com seu telefone.",
  itens_invalidos: "Escolha pelo menos um item.",
  quantidade_invalida: "Quantidade inválida.",
  produto_invalido: "Um dos produtos não está mais disponível. Atualize a página.",
  limite_diario: "Limite de itens por dia atingido. Fale com a Loove.",
  configuracao: "Sistema em configuração. Fale com a Loove.",
  esgotado: "Esse produto acabou. Atualize a página.",
  feedback_invalido: "Escolha se é uma sugestão ou uma avaliação.",
  nota_obrigatoria: "Toque nas estrelas para dar sua nota.",
  mensagem_obrigatoria: "Escreva sua sugestão antes de enviar.",
  texto_longo: "O texto ficou muito grande. Tente resumir um pouco.",
  nada_em_aberto: "Não tem nada em aberto para avisar.",
  valor_mudou: "Seu extrato mudou desde que você abriu. Atualizamos: confira o que vai pagar e pague de novo pelo código abaixo.",
  limite_feedback: "Você já mandou várias mensagens hoje. Obrigado! Tente de novo amanhã.",
};

const NOTA_TEXTO = ["", "Não gostei", "Poderia ser melhor", "Bom", "Muito bom", "Amei! 💕"];

// Limite de quanto a pessoa pode escolher de um produto
function maxQty(p) {
  return p.restantes == null ? 20 : Math.min(20, p.restantes);
}

function brl(v) {
  return (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function maskPhone(v) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function emojiFor(name = "", category = "") {
  const n = name.toLowerCase();
  const map = [
    ["cookie", "🍪"], ["brownie", "🍫"], ["docinho", "🍬"], ["brigadeiro", "🍬"], ["bolo", "🍰"],
    ["salada de fruta", "🥗"], ["fruta", "🍓"], ["pão de queijo", "🧀"], ["pão", "🥖"],
    ["bauru", "🥪"], ["sanduíche", "🥪"], ["coxinha", "🍗"], ["esfirra", "🥟"], ["calzone", "🥟"],
    ["dog", "🌭"], ["hamb", "🍔"], ["suco", "🧃"], ["café", "☕"], ["refri", "🥤"],
  ];
  const hit = map.find(([k]) => n.includes(k));
  if (hit) return hit[1];
  if (category === "Bebidas") return "🥤";
  if (category === "Salgados") return "🥐";
  return "🧁";
}

function loadCliente() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCliente(c) {
  try {
    if (c) localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* navegador sem armazenamento: segue só nesta visita */
  }
}

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error("Sem conexão com o sistema. Tente de novo.");
  return data;
}

// Caixa de pagamento Pix (copia e cola + QR) com o valor já preenchido
function PixPagamento({ cfg, valor, onErro, onJaPaguei, avisando }) {
  const code = useMemo(() => (cfg && valor > 0 ? buildPixPayload(cfg, valor) : ""), [cfg, valor]);
  const [qr, setQr] = useState("");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setCopiado(false);
    if (!code) {
      setQr("");
      return;
    }
    QRCode.toDataURL(code, { width: 440, margin: 1, color: { dark: "#3b2a2e", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [code]);

  async function copiar() {
    const ok = await copyText(code);
    if (ok) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 4000);
    } else {
      onErro && onErro("Não deu para copiar automaticamente. Use o QR Code no app do banco.");
    }
  }

  if (!code) return null;
  return (
    <div style={S.pixBox}>
      <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 2 }}>Pagar com Pix · {brl(valor)}</div>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12, lineHeight: 1.45 }}>
        Toque em <b>Copiar código Pix</b> e cole no app do seu banco, em <b>Pix copia e cola</b>. O valor já vai preenchido.
      </div>
      <button style={{ ...S.primary, ...(copiado ? { background: "var(--ok)" } : {}) }} onClick={copiar}>
        {copiado ? <><Check size={18} /> Código copiado!</> : <><Copy size={18} /> Copiar código Pix</>}
      </button>
      {qr && <img src={qr} alt="QR Code do Pix" style={{ ...S.pixQr, marginTop: 14 }} />}
      <div style={S.pixCode}>{code}</div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 10, lineHeight: 1.45 }}>
        Pagamento para <b>{cfg.nome}</b>. Depois que a Loove confirmar, aparece como pago.
      </div>
      {onJaPaguei && (
        <button style={{ ...S.outline, marginTop: 14 }} onClick={onJaPaguei} disabled={avisando}>
          {avisando ? <Loader2 size={18} className="spin" /> : <><Check size={18} /> Já paguei, avisar a Loove</>}
        </button>
      )}
    </div>
  );
}

async function pixApi(body) {
  const { data, error } = await supabase.functions.invoke("pix", { body });
  if (error || !data) throw new Error("pix_indisponivel");
  return data;
}

// Pix pelo Mercado Pago: código só desta cobrança e baixa automática quando o cliente paga.
// Se o Mercado Pago não responder, cai no Pix estático de antes (com "Já paguei").
function PixAuto({ cliente, saleIds, valor, cfg, auto, origem = "extrato", onPago, onErro, onJaPaguei, avisando }) {
  const [estado, setEstado] = useState(auto ? "gerando" : "inicio"); // inicio | gerando | aguardando | pago | expirado | falhou
  const [pix, setPix] = useState(null);
  const [qrImg, setQrImg] = useState("");
  const [copiado, setCopiado] = useState(false);
  const chave = [...(saleIds || [])].sort().join(",") + "|" + valor;

  async function gerar() {
    setEstado("gerando");
    try {
      const r = await pixApi({ acao: "criar", customer_id: cliente.id, phone: cliente.phone, sale_ids: saleIds, valor, origem });
      if (!r.ok || !r.qr_code) {
        if (r.erro && ERROS[r.erro]) onErro && onErro(ERROS[r.erro]);
        setEstado("falhou");
        return;
      }
      setPix(r);
      setEstado("aguardando");
    } catch {
      setEstado("falhou");
    }
  }

  // escolheu outras compras: começa de novo
  useEffect(() => {
    setPix(null);
    setCopiado(false);
    if (auto && saleIds && saleIds.length) gerar();
    else setEstado("inicio");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  // QR: usa a imagem do Mercado Pago; se não vier, desenha a partir do código
  useEffect(() => {
    if (!pix) return setQrImg("");
    if (pix.qr_base64) return setQrImg(`data:image/png;base64,${pix.qr_base64}`);
    QRCode.toDataURL(pix.qr_code, { width: 440, margin: 1 }).then(setQrImg).catch(() => setQrImg(""));
  }, [pix]);

  // confere a cada 5 segundos se o pagamento caiu (por até 30 minutos)
  useEffect(() => {
    if (estado !== "aguardando" || !pix) return;
    let vivo = true;
    const inicio = Date.now();
    const t = setInterval(async () => {
      if (Date.now() - inicio > 30 * 60 * 1000) return clearInterval(t);
      try {
        const r = await pixApi({ acao: "consultar", charge_id: pix.charge_id, customer_id: cliente.id, phone: cliente.phone });
        if (!vivo) return;
        if (r.ok && r.status === "pago") {
          clearInterval(t);
          setEstado("pago");
          onPago && onPago(valor);
        } else if (r.ok && (r.status === "expirado" || r.status === "cancelado")) {
          clearInterval(t);
          setEstado("expirado");
        }
      } catch {
        /* sem conexão agora: tenta de novo no próximo ciclo */
      }
    }, 5000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, pix]);

  async function copiar() {
    const ok = await copyText(pix.qr_code);
    if (ok) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 4000);
    } else onErro && onErro("Não deu para copiar automaticamente. Use o QR Code no app do banco.");
  }

  if (!valor || valor <= 0) return null;
  if (estado === "falhou") {
    return cfg ? <PixPagamento cfg={cfg} valor={valor} onErro={onErro} onJaPaguei={onJaPaguei} avisando={avisando} /> : null;
  }
  if (estado === "pago") {
    return (
      <div style={{ ...S.pixBox, borderColor: "var(--ok)" }}>
        <div style={{ ...S.successIcon, margin: "0 auto 10px" }}><Check size={30} strokeWidth={3} /></div>
        <div style={{ fontWeight: 800, fontSize: 17 }}>Pagamento confirmado! 💕</div>
        <div style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>Recebemos seu Pix de <b>{brl(valor)}</b>. Obrigado!</div>
      </div>
    );
  }
  return (
    <div style={S.pixBox}>
      <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 2 }}>Pagar com Pix · {brl(valor)}</div>
      {estado === "inicio" && (
        <button style={{ ...S.primary, marginTop: 10 }} onClick={gerar}><QrCode size={18} /> Gerar Pix de {brl(valor)}</button>
      )}
      {estado === "gerando" && (
        <div style={{ padding: "18px 0", color: "var(--muted)", fontSize: 14 }}><Loader2 size={20} className="spin" /> Gerando seu Pix...</div>
      )}
      {estado === "expirado" && (
        <>
          <div style={{ fontSize: 13.5, color: "var(--muted)", margin: "8px 0 12px" }}>Esse código Pix venceu. Gere um novo para pagar.</div>
          <button style={S.primary} onClick={gerar}><QrCode size={18} /> Gerar novo Pix</button>
        </>
      )}
      {estado === "aguardando" && pix && (
        <>
          <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12, lineHeight: 1.45 }}>
            Toque em <b>Copiar código Pix</b> e cole no app do seu banco, em <b>Pix copia e cola</b>. O valor já vai preenchido.
          </div>
          <button style={{ ...S.primary, ...(copiado ? { background: "var(--ok)" } : {}) }} onClick={copiar}>
            {copiado ? <><Check size={18} /> Código copiado!</> : <><Copy size={18} /> Copiar código Pix</>}
          </button>
          {qrImg && <img src={qrImg} alt="QR Code do Pix" style={{ ...S.pixQr, marginTop: 14 }} />}
          <div style={S.pixCode}>{pix.qr_code}</div>
          <div style={{ fontSize: 12.5, color: "var(--ink-2)", marginTop: 12, lineHeight: 1.45, display: "flex", gap: 8, alignItems: "center", justifyContent: "center" }}>
            <Loader2 size={15} className="spin" /> Assim que você pagar, a confirmação aparece aqui sozinha.
          </div>
        </>
      )}
    </div>
  );
}

export default function Pedido() {
  const [cliente, setCliente] = useState(() => loadCliente());
  const [step, setStep] = useState(() => (loadCliente() ? "produtos" : "telefone"));
  const [phone, setPhone] = useState("");
  const [encontrado, setEncontrado] = useState(null);
  const [nome, setNome] = useState("");
  const [setor, setSetor] = useState("");
  const [produtos, setProdutos] = useState([]);
  const [cart, setCart] = useState({});
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [extrato, setExtrato] = useState(null);
  const [pixCfg, setPixCfg] = useState(null);
  const [fbTipo, setFbTipo] = useState("avaliacao");
  const [fbNota, setFbNota] = useState(0);
  const [fbProduto, setFbProduto] = useState("");
  const [fbMsg, setFbMsg] = useState("");
  const [fbVolta, setFbVolta] = useState("produtos");
  const [avisoOk, setAvisoOk] = useState(null);
  const [sel, setSel] = useState(null); // compras escolhidas para pagar (null = todas em aberto)
  const [confirmPago, setConfirmPago] = useState(false);

  useEffect(() => {
    rpc("qr_produtos", {})
      .then((d) => setProdutos(d || []))
      .catch((e) => setErro(e.message));
    // Pix é opcional: se ainda não estiver configurado, o extrato só não mostra o pagamento
    supabase.rpc("qr_pix_config").then(({ data, error }) => {
      if (!error && data && data.chave) setPixCfg(data);
    });
  }, []);

  const emAberto = extrato ? Number(extrato.em_aberto) || 0 : 0;
  // Compras em aberto que dá para pagar (as com Pix já avisado ficam de fora), agrupadas por mês
  const abertos = extrato ? extrato.recentes.filter((r) => !r.pix && r.status !== "Pago") : [];
  const escolhidos = sel ? abertos.filter((r) => sel.has(r.id)) : abertos;
  const valorEscolhido = Math.round(escolhidos.reduce((a, r) => a + Number(r.total || 0), 0) * 100) / 100;
  const meses = useMemo(() => {
    if (!extrato) return [];
    const m = new Map();
    extrato.recentes.forEach((r) => {
      const k = (r.date || "").slice(0, 7);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    });
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, itens]) => {
      const [y, mo] = k.split("-");
      const nome = new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      const pagaveis = itens.filter((r) => !r.pix && r.status !== "Pago");
      return { k, nome: nome.charAt(0).toUpperCase() + nome.slice(1), itens, pagaveis, total: pagaveis.reduce((a, r) => a + Number(r.total || 0), 0) };
    });
  }, [extrato]);
  function marcar(ids, on) {
    setSel((prev) => {
      const s = new Set(prev || abertos.map((r) => r.id));
      ids.forEach((id) => (on ? s.add(id) : s.delete(id)));
      return s;
    });
  }
  const pixAgora = resultado && resultado.forma === "pix" ? Number(resultado.total) || 0 : 0;

  const itens = useMemo(
    () => produtos.filter((p) => cart[p.id] > 0).map((p) => ({ ...p, qty: cart[p.id] })),
    [produtos, cart]
  );
  const total = itens.reduce((acc, i) => acc + Number(i.price) * i.qty, 0);
  const qtdItens = itens.reduce((acc, i) => acc + i.qty, 0);

  const grupos = useMemo(() => {
    const g = {};
    produtos.forEach((p) => {
      const cat = p.category || "Outros";
      (g[cat] = g[cat] || []).push(p);
    });
    const ordem = ["Salgados", "Doces", "Bolos", "Bebidas", "Outros"];
    return Object.entries(g).sort((a, b) => ordem.indexOf(a[0]) - ordem.indexOf(b[0]));
  }, [produtos]);

  function changeQty(id, delta) {
    const p = produtos.find((x) => x.id === id);
    const limite = p ? maxQty(p) : 20;
    setCart((prev) => {
      const next = Math.max(0, Math.min(limite, (prev[id] || 0) + delta));
      return { ...prev, [id]: next };
    });
  }

  function recarregarProdutos() {
    rpc("qr_produtos", {})
      .then((d) => {
        const lista = d || [];
        setProdutos(lista);
        // Ajusta o carrinho ao que ainda tem
        setCart((prev) => {
          const next = {};
          lista.forEach((p) => {
            if (prev[p.id]) next[p.id] = Math.min(prev[p.id], maxQty(p));
          });
          return next;
        });
      })
      .catch(() => {});
  }

  async function buscarTelefone(e) {
    e && e.preventDefault();
    setErro("");
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setErro(ERROS.telefone_invalido);
      return;
    }
    setLoading(true);
    try {
      const r = await rpc("qr_identificar", { p_phone: digits });
      if (!r.ok) setErro(ERROS[r.erro] || "Não foi possível continuar.");
      else if (r.encontrado) {
        setEncontrado(r);
        setStep("confirmar");
      } else setStep("cadastro");
    } catch (err) {
      setErro(err.message);
    }
    setLoading(false);
  }

  function confirmarIdentidade() {
    const c = { id: encontrado.id, phone: encontrado.phone, nome: encontrado.nome };
    saveCliente(c);
    setCliente(c);
    setStep("produtos");
  }

  async function cadastrar(e) {
    e.preventDefault();
    setErro("");
    setLoading(true);
    try {
      const r = await rpc("qr_cadastrar", { p_phone: phone.replace(/\D/g, ""), p_nome: nome, p_setor: setor || null });
      if (!r.ok) setErro(ERROS[r.erro] || "Não foi possível cadastrar.");
      else {
        const c = { id: r.id, phone: r.phone, nome: r.nome };
        saveCliente(c);
        setCliente(c);
        setStep("produtos");
      }
    } catch (err) {
      setErro(err.message);
    }
    setLoading(false);
  }

  async function registrar(forma) {
    setErro("");
    setLoading(true);
    try {
      const r = await rpc("qr_registrar_compra", {
        p_customer_id: cliente.id,
        p_phone: cliente.phone,
        p_itens: itens.map((i) => ({ product_id: i.id, qty: i.qty })),
        p_forma: forma,
      });
      if (!r.ok) {
        if (r.erro === "esgotado") {
          setErro(
            r.restantes > 0
              ? `Só ${r.restantes === 1 ? "resta 1" : `restam ${r.restantes}`} de ${r.produto}. Ajustamos para você.`
              : `${r.produto} acabou agora há pouco. 😢`
          );
          recarregarProdutos();
        } else setErro(ERROS[r.erro] || "Não foi possível registrar.");
        if (r.erro === "cliente_nao_encontrado") sair();
      } else {
        setResultado({ ...r, forma: r.forma || forma });
        setCart({});
        recarregarProdutos();
        setStep("sucesso");
      }
    } catch (err) {
      setErro(err.message);
    }
    setConfirmOpen(false);
    setLoading(false);
  }

  async function abrirExtrato() {
    setErro("");
    setLoading(true);
    try {
      const r = await rpc("qr_meu_extrato", { p_customer_id: cliente.id, p_phone: cliente.phone });
      if (!r.ok) {
        setErro(ERROS[r.erro] || "Não foi possível abrir o extrato.");
        if (r.erro === "cliente_nao_encontrado") sair();
      } else {
        setExtrato(r);
        setAvisoOk(null);
        setSel(null);
        setStep("extrato");
      }
    } catch (err) {
      setErro(err.message);
    }
    setLoading(false);
  }

  async function atualizarExtrato() {
    try {
      const ex = await rpc("qr_meu_extrato", { p_customer_id: cliente.id, p_phone: cliente.phone });
      if (ex && ex.ok) {
        setExtrato(ex);
        setSel(null);
      }
    } catch {
      /* fica como está */
    }
  }

  async function avisarPagamento() {
    setErro("");
    setLoading(true);
    try {
      const r = await rpc("qr_avisar_pagamento", {
        p_customer_id: cliente.id,
        p_phone: cliente.phone,
        p_valor: valorEscolhido,
        p_sale_ids: escolhidos.map((x) => x.id),
      });
      if (!r.ok) {
        setErro(ERROS[r.erro] || "Não foi possível avisar.");
        if (r.erro === "cliente_nao_encontrado") sair();
      } else setAvisoOk(Number(r.valor) || valorEscolhido);
      setSel(null);
      const ex = await rpc("qr_meu_extrato", { p_customer_id: cliente.id, p_phone: cliente.phone });
      if (ex && ex.ok) setExtrato(ex);
    } catch (err) {
      setErro(err.message);
    }
    setConfirmPago(false);
    setLoading(false);
  }

  function abrirFeedback() {
    setErro("");
    setFbVolta(step === "feedback" || step === "feedbackOk" ? fbVolta : step);
    setFbTipo("avaliacao");
    setFbNota(0);
    setFbProduto("");
    setFbMsg("");
    setStep("feedback");
  }

  async function enviarFeedback(e) {
    e.preventDefault();
    setErro("");
    if (fbTipo === "avaliacao" && !fbNota) return setErro(ERROS.nota_obrigatoria);
    if (fbTipo === "sugestao" && !fbMsg.trim()) return setErro(ERROS.mensagem_obrigatoria);
    setLoading(true);
    try {
      const r = await rpc("qr_enviar_feedback", {
        p_customer_id: cliente.id,
        p_phone: cliente.phone,
        p_tipo: fbTipo,
        p_nota: fbTipo === "avaliacao" ? fbNota : null,
        p_produto: fbProduto || null,
        p_mensagem: fbMsg,
      });
      if (!r.ok) {
        setErro(ERROS[r.erro] || "Não foi possível enviar.");
        if (r.erro === "cliente_nao_encontrado") sair();
      } else setStep("feedbackOk");
    } catch (err) {
      setErro(err.message);
    }
    setLoading(false);
  }

  function sair() {
    saveCliente(null);
    setCliente(null);
    setEncontrado(null);
    setPhone("");
    setNome("");
    setSetor("");
    setCart({});
    setStep("telefone");
  }

  const primeiroNome = cliente ? cliente.nome.split(" ")[0] : "";

  return (
    <div style={S.page}>
      <div style={S.container}>
        {/* Cabeçalho */}
        <div style={S.header}>
          <img src="/logo.png" alt="Loove Doceria" style={S.logo} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={S.brand}>Loove Doceria</div>
            <div style={S.brandSub}>{cliente ? `Olá, ${primeiroNome}! 👋` : "Registre o que você pegou"}</div>
          </div>
          {cliente && step !== "sucesso" && (
            <button onClick={abrirExtrato} style={S.extratoBtn} aria-label="Meu extrato">
              <ReceiptText size={20} /> Meu extrato
            </button>
          )}
        </div>

        {erro && <div style={S.error}>{erro}</div>}

        {/* 1. Telefone */}
        {step === "telefone" && (
          <form onSubmit={buscarTelefone} style={S.card}>
            <h1 style={S.title}>Qual é o seu WhatsApp?</h1>
            <p style={S.text}>É assim que a gente sabe que é você. No primeiro acesso pedimos seu nome também.</p>
            <input
              style={S.input}
              inputMode="tel"
              autoComplete="tel"
              placeholder="(11) 99999-9999"
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              autoFocus
            />
            <button type="submit" style={S.primary} disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : "Continuar"}
            </button>
          </form>
        )}

        {/* 2a. Confirmar identidade */}
        {step === "confirmar" && encontrado && (
          <div style={S.card}>
            <h1 style={S.title}>É você?</h1>
            <div style={S.identity}>
              <div style={S.avatar}>{encontrado.nome.charAt(0)}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{encontrado.nome}</div>
                <div style={{ color: "var(--muted)", fontSize: 14 }}>{maskPhone(encontrado.phone)}</div>
              </div>
            </div>
            <button style={S.primary} onClick={confirmarIdentidade}>Sim, sou eu</button>
            <button style={S.secondary} onClick={() => { setEncontrado(null); setStep("telefone"); }}>Não, digitar outro número</button>
          </div>
        )}

        {/* 2b. Cadastro */}
        {step === "cadastro" && (
          <form onSubmit={cadastrar} style={S.card}>
            <button type="button" onClick={() => setStep("telefone")} style={S.back}><ArrowLeft size={16} /> Voltar</button>
            <h1 style={S.title}>Primeiro acesso</h1>
            <p style={S.text}>Só desta vez. Nas próximas, o celular já lembra de você.</p>
            <label style={S.label}>Nome completo</label>
            <input style={S.input} placeholder="Ex: Leonardo dos Santos" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" autoFocus />
            <label style={S.label}>Setor <span style={{ fontWeight: 500, color: "var(--muted-2)" }}>(opcional)</span></label>
            <input style={S.input} placeholder="Ex: Financeiro" value={setor} onChange={(e) => setSetor(e.target.value)} />
            <div style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 14px" }}>WhatsApp: <b>{phone}</b></div>
            <button type="submit" style={S.primary} disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : "Cadastrar e continuar"}
            </button>
          </form>
        )}

        {/* 3. Produtos */}
        {step === "produtos" && cliente && (
          <>
            <div style={{ fontSize: 15, color: "var(--ink-2)", margin: "4px 2px 14px", fontWeight: 600 }}>O que você pegou hoje?</div>
            {produtos.length === 0 && !erro && (
              <div style={{ textAlign: "center", padding: 30, color: "var(--muted)" }}><Loader2 size={22} className="spin" /></div>
            )}
            {grupos.map(([cat, lista]) => (
              <div key={cat} style={{ marginBottom: 18 }}>
                <div style={S.catTitle}>{cat}</div>
                <div style={S.grid}>
                  {lista.map((p) => {
                    const q = cart[p.id] || 0;
                    const esgotado = p.restantes === 0;
                    const noLimite = q >= maxQty(p);
                    return (
                      <div
                        key={p.id}
                        style={{ ...S.product, ...(q > 0 ? S.productActive : {}), ...(esgotado ? S.productOff : {}) }}
                        onClick={() => !esgotado && q === 0 && changeQty(p.id, 1)}
                      >
                        <ProdutoIcone name={p.name} size={64} fallback={<div style={S.emoji}>{emojiFor(p.name, p.category)}</div>} />
                        <div style={S.productName}>{p.name.charAt(0).toUpperCase() + p.name.slice(1)}</div>
                        <div style={S.price}>{brl(p.price)}</div>
                        {p.restantes != null && p.restantes > 0 && p.restantes <= 5 && (
                          <div style={S.restam}>{p.restantes === 1 ? "Último!" : `Restam ${p.restantes}`}</div>
                        )}
                        {esgotado ? (
                          <div style={S.esgotado}>Esgotado</div>
                        ) : q === 0 ? (
                          <button style={S.addBtn} onClick={(e) => { e.stopPropagation(); changeQty(p.id, 1); }}>
                            <Plus size={16} /> Adicionar
                          </button>
                        ) : (
                          <div style={S.stepper} onClick={(e) => e.stopPropagation()}>
                            <button style={S.stepBtn} onClick={() => changeQty(p.id, -1)} aria-label="Diminuir"><Minus size={16} /></button>
                            <span style={{ fontWeight: 800, fontSize: 17, minWidth: 22, textAlign: "center" }}>{q}</span>
                            <button style={{ ...S.stepBtn, ...(noLimite ? { opacity: 0.35, cursor: "default" } : {}) }} onClick={() => changeQty(p.id, 1)} disabled={noLimite} aria-label="Aumentar"><Plus size={16} /></button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {produtos.length > 0 && (
              <button onClick={abrirFeedback} style={S.feedbackCard}>
                <div style={S.feedbackCardIcon}><MessageSquareHeart size={24} /></div>
                <div style={{ flex: 1, textAlign: "left" }}>
                  <div style={{ fontWeight: 800, fontSize: 16, color: "var(--ink)" }}>Deixe sua sugestão ou avaliação</div>
                  <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2, lineHeight: 1.4 }}>Conta pra gente o que achou ou o que podemos melhorar. Só a Loove lê. 💕</div>
                </div>
                <ChevronRight size={20} style={{ color: "var(--brand)", flexShrink: 0 }} />
              </button>
            )}
            <button onClick={sair} style={S.switchUser}><LogOut size={14} /> Não é você? Trocar de pessoa</button>
            <div style={{ height: 96 }} />
          </>
        )}

        {/* 4. Sucesso */}
        {step === "sucesso" && resultado && (
          <div style={{ ...S.card, textAlign: "center" }}>
            <div style={S.successIcon}><Check size={34} strokeWidth={3} /></div>
            <h1 style={{ ...S.title, marginTop: 14 }}>{resultado.forma === "pix" ? `Falta só o Pix, ${primeiroNome}!` : `Prontinho, ${primeiroNome}!`}</h1>
            <p style={S.text}>
              {resultado.forma === "pix"
                ? "Sua compra foi registrada. Agora é só pagar com o código abaixo."
                : "Sua compra foi anotada na sua conta. Bom apetite! 🧁"}
            </p>
            <div style={S.summary}>
              {resultado.itens.map((i, idx) => (
                <div key={idx} style={S.summaryRow}>
                  <span>{i.qty}x {i.produto}</span>
                  <span style={{ fontWeight: 700 }}>{brl(i.total)}</span>
                </div>
              ))}
              <div style={{ ...S.summaryRow, borderTop: "1px solid var(--line)", paddingTop: 10, marginTop: 4 }}>
                <span style={{ fontWeight: 700 }}>Total desta compra</span>
                <span style={{ fontWeight: 800, color: "var(--brand)" }}>{brl(resultado.total)}</span>
              </div>
            </div>
            {resultado.forma === "pix" && pixCfg && (
              <div style={{ textAlign: "left" }}>
                {resultado.sale_ids && resultado.sale_ids.length ? (
                  <PixAuto cliente={cliente} saleIds={resultado.sale_ids} valor={pixAgora} cfg={pixCfg} auto origem="compra" onErro={setErro} />
                ) : (
                  <PixPagamento cfg={pixCfg} valor={pixAgora} onErro={setErro} />
                )}
              </div>
            )}
            <div style={{ fontSize: 14, color: "var(--ink-2)", marginBottom: 16 }}>
              Anotado na sua conta (em aberto): <b>{brl(resultado.em_aberto)}</b>
            </div>
            <button style={S.primary} onClick={() => setStep("produtos")}>Registrar outra coisa</button>
            <button style={S.secondary} onClick={abrirExtrato}>Ver meu extrato</button>
            <button style={S.feedbackLink} onClick={abrirFeedback}>
              <MessageSquareHeart size={16} /> Deixar uma sugestão ou avaliação
            </button>
          </div>
        )}

        {/* 6. Sugestões e avaliações (privado: só a Loove vê) */}
        {step === "feedback" && cliente && (
          <form onSubmit={enviarFeedback} style={S.card}>
            <button type="button" onClick={() => { setErro(""); setStep(fbVolta === "extrato" && !extrato ? "produtos" : fbVolta); }} style={S.back}><ArrowLeft size={16} /> Voltar</button>
            <h1 style={S.title}>Fale com a Loove</h1>
            <p style={{ ...S.text, marginBottom: 12 }}>Conta pra gente o que achou ou o que podemos melhorar.</p>
            <div style={S.privado}>🔒 Só a equipe da Loove lê. Nada fica público.</div>

            <div style={S.tabs}>
              <button type="button" style={{ ...S.tab, ...(fbTipo === "avaliacao" ? S.tabOn : {}) }} onClick={() => { setErro(""); setFbTipo("avaliacao"); }}>
                <Star size={16} /> Avaliação
              </button>
              <button type="button" style={{ ...S.tab, ...(fbTipo === "sugestao" ? S.tabOn : {}) }} onClick={() => { setErro(""); setFbTipo("sugestao"); }}>
                <Lightbulb size={16} /> Sugestão
              </button>
            </div>

            {fbTipo === "avaliacao" && (
              <>
                <label style={S.label}>Sua nota</label>
                <div style={S.stars}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button type="button" key={n} onClick={() => setFbNota(n)} style={S.starBtn} aria-label={`${n} estrela${n > 1 ? "s" : ""}`}>
                      <Star size={34} strokeWidth={1.8} color={n <= fbNota ? "#e7a93b" : "#d9c9cc"} fill={n <= fbNota ? "#f3bd4f" : "none"} />
                    </button>
                  ))}
                </div>
                <div style={{ textAlign: "center", fontSize: 14, fontWeight: 700, color: "var(--ink-2)", minHeight: 20, marginBottom: 12 }}>{NOTA_TEXTO[fbNota]}</div>
                <label style={S.label}>Sobre qual produto? <span style={{ fontWeight: 500, color: "var(--muted-2)" }}>(opcional)</span></label>
                <select style={{ ...S.input, fontSize: 16 }} value={fbProduto} onChange={(e) => setFbProduto(e.target.value)}>
                  <option value="">A Loove em geral</option>
                  {produtos.map((p) => (
                    <option key={p.id} value={p.name}>{p.name.charAt(0).toUpperCase() + p.name.slice(1)}</option>
                  ))}
                </select>
              </>
            )}

            <label style={S.label}>
              {fbTipo === "sugestao" ? "Sua sugestão" : <>Quer contar mais? <span style={{ fontWeight: 500, color: "var(--muted-2)" }}>(opcional)</span></>}
            </label>
            <textarea
              style={{ ...S.input, fontSize: 16, minHeight: 120, resize: "vertical", fontFamily: "inherit", lineHeight: 1.45 }}
              placeholder={fbTipo === "sugestao" ? "Ex: Poderiam ter uma opção sem açúcar..." : "O que você gostou ou o que podemos melhorar?"}
              value={fbMsg}
              maxLength={1000}
              onChange={(e) => setFbMsg(e.target.value)}
            />
            <div style={{ fontSize: 12, color: "var(--muted-2)", textAlign: "right", marginTop: -8, marginBottom: 12 }}>{fbMsg.length}/1000</div>
            <button type="submit" style={S.primary} disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : "Enviar para a Loove"}
            </button>
          </form>
        )}

        {step === "feedbackOk" && (
          <div style={{ ...S.card, textAlign: "center" }}>
            <div style={S.successIcon}><MessageSquareHeart size={32} /></div>
            <h1 style={{ ...S.title, marginTop: 14 }}>Obrigado, {primeiroNome}!</h1>
            <p style={S.text}>Sua mensagem chegou direto pra equipe da Loove. A gente lê tudo com carinho. 💕</p>
            <button style={S.primary} onClick={() => setStep("produtos")}>Voltar ao cardápio</button>
          </div>
        )}

        {/* 5. Extrato */}
        {step === "extrato" && extrato && (
          <div style={S.card}>
            <button onClick={() => setStep("produtos")} style={S.back}><ArrowLeft size={16} /> Voltar</button>
            <h1 style={S.title}>Meu extrato</h1>
            <div style={S.openBox}>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", opacity: 0.85 }}>Em aberto</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 30, fontWeight: 700 }}>{brl(extrato.em_aberto)}</div>
            </div>
            {avisoOk != null && (
              <div style={S.avisoOk}>
                <Check size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>Pronto! Avisamos a Loove que você pagou <b>{brl(avisoOk)}</b>. Assim que ela conferir no banco, sua conta fica em dia. 💕</span>
              </div>
            )}
            {Number(extrato.pix_aguardando) > 0 && (
              <div style={S.pixWait}>
                Pix de <b>{brl(extrato.pix_aguardando)}</b> aguardando a Loove conferir no banco. Se você ainda não pagou, fale com a Loove.
              </div>
            )}
            {extrato.recentes.length === 0 && <div style={{ color: "var(--muted)", fontSize: 14 }}>Nada em aberto. Você está em dia! 💕</div>}

            {abertos.length > 0 && (
              <>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)", margin: "4px 0 2px" }}>O que você quer pagar?</div>
                <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 10 }}>Pague tudo, só um mês ou escolha as compras.</div>
                <div style={S.chips}>
                  <button type="button" style={{ ...S.chip, ...(escolhidos.length === abertos.length ? S.chipOn : {}) }} onClick={() => setSel(null)}>
                    Tudo · {brl(emAberto)}
                  </button>
                  {meses.length > 1 && meses.filter((m) => m.pagaveis.length > 0).map((m) => {
                    const so = escolhidos.length === m.pagaveis.length && m.pagaveis.every((r) => escolhidos.includes(r));
                    return (
                      <button type="button" key={m.k} style={{ ...S.chip, ...(so ? S.chipOn : {}) }} onClick={() => setSel(new Set(m.pagaveis.map((r) => r.id)))}>
                        Só {m.nome.split(" ")[0].toLowerCase()} · {brl(m.total)}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {meses.map((m) => {
              const marcadosMes = m.pagaveis.filter((r) => escolhidos.includes(r)).length;
              const mesTodo = m.pagaveis.length > 0 && marcadosMes === m.pagaveis.length;
              return (
                <div key={m.k} style={S.mesBox}>
                  <div style={S.mesHead}>
                    {m.pagaveis.length > 0 ? (
                      <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", flex: 1 }}>
                        <input type="checkbox" style={S.check} checked={mesTodo} ref={(el) => el && (el.indeterminate = marcadosMes > 0 && !mesTodo)}
                          onChange={(e) => marcar(m.pagaveis.map((r) => r.id), e.target.checked)} />
                        <span style={{ fontWeight: 800 }}>{m.nome}</span>
                      </label>
                    ) : (
                      <span style={{ fontWeight: 800, flex: 1 }}>{m.nome}</span>
                    )}
                    <span style={{ fontWeight: 800 }}>{brl(m.total)}</span>
                  </div>
                  {m.itens.map((r) => {
                    const pagavel = !r.pix && r.status !== "Pago";
                    return (
                      <label key={r.id} style={{ ...S.extratoRow, cursor: pagavel ? "pointer" : "default", opacity: pagavel ? 1 : 0.6 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {pagavel ? (
                            <input type="checkbox" style={S.check} checked={escolhidos.includes(r)} onChange={(e) => marcar([r.id], e.target.checked)} />
                          ) : (
                            <span style={{ width: 20 }} />
                          )}
                          <div>
                            <div style={{ fontWeight: 600 }}>{r.qty > 1 ? `${r.qty}x ` : ""}{r.produto}</div>
                            <div style={{ fontSize: 12, color: "var(--muted)" }}>
                              {r.date.split("-").reverse().join("/")} · {r.pix ? "Pix aguardando confirmação" : "Anotado"}
                            </div>
                          </div>
                        </div>
                        <div style={{ fontWeight: 700 }}>{brl(r.total)}</div>
                      </label>
                    );
                  })}
                </div>
              );
            })}

            {abertos.length > 0 && valorEscolhido <= 0 && (
              <div style={{ ...S.pixWait, marginTop: 4 }}>Marque o que você quer pagar para gerar o Pix.</div>
            )}
            {pixCfg && valorEscolhido > 0 && (
              <PixAuto
                cliente={cliente}
                saleIds={escolhidos.map((r) => r.id)}
                valor={valorEscolhido}
                cfg={pixCfg}
                onErro={setErro}
                onJaPaguei={() => setConfirmPago(true)}
                avisando={loading}
                onPago={() => setTimeout(atualizarExtrato, 3500)}
              />
            )}
          </div>
        )}
      </div>

      {/* Barra de confirmação fixa */}
      {step === "produtos" && qtdItens > 0 && (
        <div style={S.bottomBar}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>{qtdItens} {qtdItens === 1 ? "item" : "itens"}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "var(--ink)" }}>{brl(total)}</div>
          </div>
          <button style={{ ...S.primary, width: "auto", padding: "14px 22px", margin: 0 }} onClick={() => setConfirmOpen(true)}>
            Confirmar
          </button>
        </div>
      )}

      {/* Confirmar "Já paguei" */}
      {confirmPago && (
        <div style={S.sheetBackdrop} onClick={() => !loading && setConfirmPago(false)}>
          <div style={S.sheet} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 6 }}>Você já fez o Pix?</div>
            <div style={{ fontSize: 14, color: "var(--muted)", marginBottom: 16, lineHeight: 1.5 }}>
              Vamos avisar a Loove que você pagou <b style={{ color: "var(--ink)" }}>{brl(valorEscolhido)}</b>
              {escolhidos.length < abertos.length ? ` (${escolhidos.length} de ${abertos.length} compras)` : ""}. Ela confere no banco e dá baixa no que você pagou.
            </div>
            <button style={S.primary} onClick={avisarPagamento} disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : <><Check size={18} /> Sim, já paguei</>}
            </button>
            <button style={S.secondary} onClick={() => setConfirmPago(false)} disabled={loading}>Ainda não</button>
          </div>
        </div>
      )}

      {/* Confirmação */}
      {confirmOpen && (
        <div style={S.sheetBackdrop} onClick={() => !loading && setConfirmOpen(false)}>
          <div style={S.sheet} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 4 }}>Confirmar compra</div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>Compra de <b>{cliente && cliente.nome}</b>. Como você quer pagar?</div>
            {itens.map((i) => (
              <div key={i.id} style={S.summaryRow}>
                <span>{i.qty}x {i.name}</span>
                <span style={{ fontWeight: 700 }}>{brl(Number(i.price) * i.qty)}</span>
              </div>
            ))}
            <div style={{ ...S.summaryRow, borderTop: "1px solid var(--line)", paddingTop: 10, marginTop: 6, marginBottom: 16 }}>
              <span style={{ fontWeight: 700 }}>Total</span>
              <span style={{ fontWeight: 800, color: "var(--brand)", fontSize: 18 }}>{brl(total)}</span>
            </div>
            {pixCfg && (
              <button style={S.primary} onClick={() => registrar("pix")} disabled={loading}>
                {loading ? <Loader2 size={18} className="spin" /> : <><QrCode size={18} /> Pagar agora (Pix)</>}
              </button>
            )}
            <button style={pixCfg ? S.outline : S.primary} onClick={() => registrar("anotar")} disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : <><NotebookPen size={18} /> Anotar na minha conta</>}
            </button>
            <button style={S.secondary} onClick={() => setConfirmOpen(false)} disabled={loading}>Voltar e editar</button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
      `}</style>
    </div>
  );
}

const S = {
  chips: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { border: "1.5px solid var(--line)", background: "var(--surface)", color: "var(--ink-2)", borderRadius: 999, padding: "8px 13px", fontSize: 13.5, fontWeight: 700, cursor: "pointer" },
  chipOn: { borderColor: "var(--brand)", background: "var(--brand-soft)", color: "var(--brand)" },
  mesBox: { border: "1px solid var(--line-soft)", borderRadius: 16, padding: "4px 14px 2px", marginBottom: 12 },
  mesHead: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 0", fontSize: 15 },
  check: { width: 20, height: 20, accentColor: "var(--brand)", flexShrink: 0, cursor: "pointer" },
  feedbackCard: { display: "flex", alignItems: "center", gap: 12, width: "100%", background: "var(--surface)", border: "1.5px dashed var(--brand)", borderRadius: 18, padding: "16px 14px", margin: "6px 0 18px", cursor: "pointer", boxShadow: "0 4px 14px rgba(224,104,122,0.10)" },
  feedbackCardIcon: { width: 46, height: 46, borderRadius: 14, background: "var(--brand-soft)", color: "var(--brand)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  avisoOk: { display: "flex", gap: 8, background: "var(--ok-soft, #e3f4ea)", color: "var(--ok, #1f8f55)", borderRadius: 14, padding: "12px 14px", fontSize: 14, lineHeight: 1.45, fontWeight: 600, marginBottom: 14 },
  feedbackLink: { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", border: "none", background: "transparent", color: "var(--brand)", fontSize: 14, fontWeight: 700, padding: "12px 0 2px", cursor: "pointer" },
  privado: { background: "var(--brand-soft)", color: "var(--ink-2)", borderRadius: 12, padding: "10px 12px", fontSize: 13, fontWeight: 600, marginBottom: 16 },
  tabs: { display: "flex", gap: 8, marginBottom: 16 },
  tab: { flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "11px 0", borderRadius: 12, border: "1.5px solid var(--line)", background: "var(--surface)", color: "var(--muted)", fontSize: 15, fontWeight: 700, cursor: "pointer" },
  tabOn: { borderColor: "var(--brand)", background: "var(--brand-soft)", color: "var(--brand)" },
  stars: { display: "flex", justifyContent: "center", gap: 6, marginBottom: 6 },
  starBtn: { background: "none", border: "none", padding: 2, cursor: "pointer", lineHeight: 0 },
  outline: { width: "100%", border: "1.5px solid var(--brand)", borderRadius: 14, padding: "14px 0", background: "var(--surface)", color: "var(--brand)", fontSize: 16, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 10 },
  pixWait: { background: "var(--gold-soft, #fdf3e1)", color: "var(--ink-2)", borderRadius: 14, padding: "12px 14px", fontSize: 13.5, lineHeight: 1.45, marginBottom: 14 },
  page: {
    minHeight: "100vh",
    background: "radial-gradient(700px 320px at 50% -80px, rgba(201,92,112,0.16), transparent 70%), var(--bg)",
    fontFamily: "var(--font-body)",
    color: "var(--ink)",
  },
  container: { maxWidth: 520, margin: "0 auto", padding: "18px 16px 24px" },
  header: { display: "flex", alignItems: "center", gap: 12, marginBottom: 18 },
  logo: { width: 48, height: 48, borderRadius: 16, objectFit: "cover", boxShadow: "0 0 0 3px var(--brand-soft)" },
  brand: { fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 20 },
  brandSub: { fontSize: 14, color: "var(--muted)", fontWeight: 500 },
  extratoBtn: { background: "var(--surface)", border: "1.5px solid var(--brand-line, #f2c9cf)", borderRadius: 14, height: 46, padding: "0 14px", display: "flex", alignItems: "center", gap: 7, color: "var(--brand)", fontSize: 15, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", boxShadow: "0 2px 8px rgba(224,104,122,0.10)" },
  ghostBtn: { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, width: 42, height: 42, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--brand)", cursor: "pointer" },
  card: { background: "var(--surface)", border: "1px solid var(--line-soft)", borderRadius: 22, padding: 22, boxShadow: "var(--shadow-md)", display: "flex", flexDirection: "column" },
  title: { fontFamily: "var(--font-display)", fontSize: 26, margin: "0 0 6px", fontWeight: 700 },
  text: { fontSize: 14.5, color: "var(--muted)", margin: "0 0 18px", lineHeight: 1.5 },
  label: { fontSize: 13, fontWeight: 600, color: "var(--ink-2)", marginBottom: 6 },
  input: { border: "1.5px solid var(--line)", borderRadius: 14, padding: "15px 16px", fontSize: 18, outline: "none", marginBottom: 14, background: "#fff", color: "var(--ink)", width: "100%", boxSizing: "border-box" },
  primary: { width: "100%", border: "none", borderRadius: 14, padding: "15px 0", background: "var(--brand)", color: "#fff", fontSize: 16, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: "0 10px 20px -10px rgba(201,92,112,0.8)", marginTop: 4 },
  secondary: { width: "100%", border: "none", background: "transparent", color: "var(--muted)", fontSize: 14, fontWeight: 600, padding: "14px 0 4px", cursor: "pointer" },
  back: { alignSelf: "flex-start", background: "none", border: "none", color: "var(--muted)", fontWeight: 600, fontSize: 13, display: "flex", alignItems: "center", gap: 4, padding: 0, marginBottom: 10, cursor: "pointer" },
  error: { background: "var(--danger-soft)", color: "var(--danger)", borderRadius: 12, padding: "11px 14px", fontSize: 14, fontWeight: 600, marginBottom: 14 },
  identity: { display: "flex", alignItems: "center", gap: 14, background: "var(--brand-soft)", borderRadius: 16, padding: 16, margin: "8px 0 18px" },
  avatar: { width: 48, height: 48, borderRadius: 14, background: "var(--brand)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 20 },
  catTitle: { fontSize: 12, fontWeight: 800, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.8px", margin: "0 2px 8px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 },
  product: { background: "var(--surface)", border: "1.5px solid var(--line-soft)", borderRadius: 18, padding: "14px 12px 12px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 4, cursor: "pointer", boxShadow: "var(--shadow-sm)", userSelect: "none" },
  productActive: { borderColor: "var(--brand)", background: "#fffafa", boxShadow: "0 0 0 3px var(--brand-soft)" },
  emoji: { fontSize: 34, lineHeight: 1.1, marginBottom: 2 },
  productName: { fontSize: 14.5, fontWeight: 700, color: "var(--ink)", minHeight: 36, display: "flex", alignItems: "center" },
  price: { fontSize: 14, fontWeight: 700, color: "var(--brand)", marginBottom: 6 },
  addBtn: { width: "100%", border: "1.5px solid var(--brand-line)", background: "var(--brand-soft)", color: "var(--brand)", borderRadius: 12, padding: "9px 0", fontWeight: 700, fontSize: 13.5, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer" },
  stepper: { width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--brand)", color: "#fff", borderRadius: 12, padding: 4 },
  stepBtn: { width: 34, height: 32, border: "none", borderRadius: 9, background: "rgba(255,255,255,0.2)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" },
  switchUser: { display: "flex", alignItems: "center", gap: 6, margin: "6px auto 0", background: "none", border: "none", color: "var(--muted)", fontSize: 13, fontWeight: 600, cursor: "pointer" },
  bottomBar: { position: "fixed", left: 0, right: 0, bottom: 0, background: "rgba(255,255,255,0.96)", backdropFilter: "blur(8px)", borderTop: "1px solid var(--line)", padding: "12px 16px calc(12px + env(safe-area-inset-bottom))", display: "flex", alignItems: "center", gap: 12, maxWidth: 520, margin: "0 auto", boxSizing: "border-box" },
  sheetBackdrop: { position: "fixed", inset: 0, background: "rgba(58,36,40,0.45)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 50 },
  sheet: { background: "var(--surface)", borderRadius: "24px 24px 0 0", padding: "22px 20px calc(18px + env(safe-area-inset-bottom))", width: "100%", maxWidth: 520, boxSizing: "border-box" },
  summary: { background: "var(--bg)", borderRadius: 16, padding: "12px 14px", margin: "6px 0 14px", textAlign: "left" },
  summaryRow: { display: "flex", justifyContent: "space-between", fontSize: 15, padding: "5px 0", gap: 12 },
  successIcon: { width: 72, height: 72, borderRadius: "50%", background: "var(--ok)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", margin: "6px auto 0", boxShadow: "0 0 0 8px var(--ok-soft)" },
  openBox: { background: "linear-gradient(135deg, var(--brand) 0%, #d97b8c 100%)", color: "#fff", borderRadius: 18, padding: "16px 18px", margin: "8px 0 18px" },
  pixBox: { border: "1.5px solid var(--brand-line)", background: "var(--brand-soft)", borderRadius: 18, padding: "16px 16px 14px", margin: "0 0 18px", display: "flex", flexDirection: "column", textAlign: "center" },
  pixQr: { width: 180, height: 180, alignSelf: "center", borderRadius: 12, background: "#fff", padding: 8, marginBottom: 12, boxSizing: "content-box" },
  pixCode: { fontFamily: "monospace", fontSize: 11, color: "var(--muted)", wordBreak: "break-all", background: "#fff", borderRadius: 10, padding: "8px 10px", marginTop: 10, textAlign: "left", userSelect: "all" },
  productOff: { opacity: 0.5, cursor: "default", boxShadow: "none" },
  esgotado: { width: "100%", borderRadius: 12, padding: "9px 0", fontWeight: 800, fontSize: 13, color: "var(--muted)", background: "var(--line-soft)", textAlign: "center" },
  restam: { fontSize: 11.5, fontWeight: 800, color: "var(--danger)", marginTop: -4, marginBottom: 4 },
  extratoRow: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderTop: "1px solid var(--line-soft)", fontSize: 14.5 },
};
