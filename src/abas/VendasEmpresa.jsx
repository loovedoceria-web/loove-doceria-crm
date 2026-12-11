import { useState, useEffect, useMemo, useRef } from "react";
import {
  Trash2,
  Search,
  CheckCircle2,
  Clock,
  Lock as LockIcon,
  FileText,
  Pencil,
  Calendar,
  ChevronDown,
  SlidersHorizontal,
  Image as ImageIcon,
} from "lucide-react";
import jsPDF from "jspdf";
import "jspdf-autotable";
import { brl, formatDatePt } from "../utils/formatacao";
import { getCycleBounds, getCycleForDate, todayISO } from "../utils/datas";
import { personKey } from "../utils/vendas";
import { HEX } from "../utils/cores";
import { inputStyle } from "../componentes/estilos";
import { EmptyState, Modal, PixBadge, QrBadge } from "../componentes/ui";


// ─── MÓDULO: VENDAS EMPRESA (COM CICLO MENSAL CUSTOMIZÁVEL) ────────────────────
export function VendasEmpresa({
  sales,
  products,
  onAdd,
  onRemove,
  onUpdate,
  onBulkUpdate,
  customers = [],
  requestDelete,
  cycleStartDay,
  onUpdateCycleStartDay,
}) {
  const [viewMode, setViewMode] = useState("mes");
  const [selectedDay, setSelectedDay] = useState(todayISO());

  const [editingSaleId, setEditingSaleId] = useState(null);
  const [personName, setPersonName] = useState("");
  const [productName, setProductName] = useState("");
  const [qty, setQty] = useState("1");
  const [total, setTotal] = useState("");
  const [date, setDate] = useState(todayISO());

  // Ciclo selecionado para a visão mensal ("YYYY-MM")
  const currentInitialCycle = useMemo(() => getCycleForDate(todayISO(), cycleStartDay), [cycleStartDay]);
  const [selectedCycle, setSelectedCycle] = useState(currentInitialCycle);
  const [searchFilter, setSearchFilter] = useState("");
  
  const [expandedCards, setExpandedCards] = useState({});

  // Dropdowns & Modais
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);

  const [isConfigCycleOpen, setIsConfigCycleOpen] = useState(false);
  const [tempCycleDay, setTempCycleDay] = useState(cycleStartDay);

  // Sincroniza se o ciclo mudar externamente
  useEffect(() => {
    setTempCycleDay(cycleStartDay);
  }, [cycleStartDay]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleExpand = (name) => {
    setExpandedCards((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  function parseSaleTarget(fullString) {
    if (!fullString) return { person: "Desconhecido", product: "Item Geral" };
    const parts = fullString.split("—").map((p) => p.trim());
    if (parts.length >= 2) {
      return { person: parts[0], product: parts.slice(1).join(" — ") };
    }
    return { person: parts[0], product: "Venda Empresa" };
  }

  function handleProductChange(newProdName) {
    setProductName(newProdName);
    if (!newProdName) return;

    const matchedProduct = products.find(
      (p) => p.name.toLowerCase().trim() === newProdName.toLowerCase().trim()
    );

    if (matchedProduct && matchedProduct.price) {
      const q = Math.max(1, parseInt(qty) || 1);
      setTotal((matchedProduct.price * q).toFixed(2));
    }
  }

  function handleQtyChange(newQty) {
    setQty(newQty);
    if (!productName) return;

    const matchedProduct = products.find(
      (p) => p.name.toLowerCase().trim() === productName.toLowerCase().trim()
    );

    if (matchedProduct && matchedProduct.price) {
      const q = Math.max(1, parseInt(newQty) || 1);
      setTotal((matchedProduct.price * q).toFixed(2));
    }
  }

  const existingPeople = useMemo(() => {
    const byKey = new Map();
    sales.forEach((s) => {
      if (s.payment === "Empresa (Fiado)" && s.product_name) {
        const { person } = parseSaleTarget(s.product_name);
        const k = personKey(person);
        if (k && !byKey.has(k)) byKey.set(k, person.trim());
      }
    });
    // Clientes cadastrados entram na lista com o nome completo
    customers.filter((c) => c.active).forEach((c) => byKey.set(personKey(c.full_name), c.full_name));
    return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [sales, customers]);

  const companySales = useMemo(() => {
    return sales.filter((s) => s.payment === "Empresa (Fiado)");
  }, [sales]);

  // Lista dinâmica de ciclos disponíveis baseada nas datas das vendas com o corte configurado
  const ciclosDisponiveis = useMemo(() => {
    const setCiclos = new Set([getCycleForDate(todayISO(), cycleStartDay)]);
    companySales.forEach((s) => {
      if (s.date) {
        setCiclos.add(getCycleForDate(s.date, cycleStartDay));
      }
    });
    return Array.from(setCiclos).sort().reverse();
  }, [companySales, cycleStartDay]);

  // Se o ciclo selecionado não constar mais nos ciclos disponíveis após mudar o dia, ajusta
  useEffect(() => {
    if (!ciclosDisponiveis.includes(selectedCycle)) {
      setSelectedCycle(ciclosDisponiveis[0] || currentInitialCycle);
    }
  }, [ciclosDisponiveis, selectedCycle, currentInitialCycle]);

  // Retorna texto amigável do ciclo com as datas de início e término legíveis
  function formatCycleLabel(cycleKey) {
    const [y, m] = cycleKey.split("-");
    const dataRef = new Date(Number(y), Number(m) - 1, 1);
    const monthName = dataRef.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    
    if (cycleStartDay <= 1) {
      return monthName.charAt(0).toUpperCase() + monthName.slice(1);
    }

    const { startDate, endDate } = getCycleBounds(cycleKey, cycleStartDay);
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} (${formatDatePt(startDate)} a ${formatDatePt(endDate)})`;
  }

  // Filtragem estrita pelo ciclo
  const listaDetalhadaMes = useMemo(() => {
    return companySales.filter((s) => s.date && getCycleForDate(s.date, cycleStartDay) === selectedCycle);
  }, [companySales, selectedCycle, cycleStartDay]);

  const isMonthClosed = useMemo(() => {
    if (listaDetalhadaMes.length === 0) return false;
    return listaDetalhadaMes.every((s) => s.status === "Pago");
  }, [listaDetalhadaMes]);

  const listaDetalhadaDia = useMemo(() => {
    let list = companySales.filter((s) => s.date === selectedDay);
    if (searchFilter.trim()) {
      list = list.filter((s) => {
        const { person } = parseSaleTarget(s.product_name);
        return person.toLowerCase().includes(searchFilter.toLowerCase());
      });
    }
    return list;
  }, [companySales, selectedDay, searchFilter]);

  const totalDia = useMemo(() => {
    return listaDetalhadaDia.reduce((acc, s) => acc + Number(s.total || 0), 0);
  }, [listaDetalhadaDia]);

  function startEditSale(s) {
    const { person, product } = parseSaleTarget(s.product_name);
    setEditingSaleId(s.id);
    setPersonName(person);
    setProductName(product === "Venda Empresa" || product === "Item Geral" ? "" : product);
    setQty(s.qty || 1);
    setTotal(s.total);
    setDate(s.date || todayISO());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEditSale() {
    setEditingSaleId(null);
    setPersonName("");
    setProductName("");
    setQty("1");
    setTotal("");
    setDate(todayISO());
  }

  async function submit() {
    const saleCycle = getCycleForDate(date, cycleStartDay);
    if (isMonthClosed && saleCycle === selectedCycle) {
      alert("Este ciclo mensal já está fechado. Não é possível adicionar ou alterar lançamentos nele.");
      return;
    }
    if (!personName.trim() || !total || !date) return;

    const storedProductName = productName.trim()
      ? `${personName.trim()} — ${productName.trim()}`
      : personName.trim();

    const finalQty = Math.max(1, parseInt(qty) || 1);
    // Se o nome bate com um cliente cadastrado, a venda fica ligada ao cadastro dele
    const matched = customers.find((c) => personKey(c.full_name) === personKey(personName));
    const customerId = matched ? matched.id : null;

    if (editingSaleId) {
      const success = await onUpdate(editingSaleId, {
        date: date,
        product_name: storedProductName,
        qty: finalQty,
        total: parseFloat(total),
        customer_id: customerId,
      });
      if (success !== false) cancelEditSale();
    } else {
      await onAdd({
        date: date,
        product_name: storedProductName,
        qty: finalQty,
        total: parseFloat(total),
        payment: "Empresa (Fiado)",
        status: "Pendente",
        customer_id: customerId,
      });
      cancelEditSale();
    }
  }

  const resumoMes = useMemo(() => {
    const map = {};
    listaDetalhadaMes.forEach((s) => {
      const { person, product } = parseSaleTarget(s.product_name);
      const k = s.customer_id || personKey(person);
      if (!map[k]) {
        map[k] = { name: person, sum: 0, paidSum: 0, pendingSum: 0, items: [], viaQr: false };
      }
      if (s.source === "qr") map[k].viaQr = true;
      const itemVal = Number(s.total);
      map[k].sum += itemVal;
      if (s.status === "Pago") {
        map[k].paidSum += itemVal;
      } else {
        map[k].pendingSum += itemVal;
      }
      map[k].items.push({ ...s, parsedProduct: product });
    });

    let entries = Object.values(map).map((data) => {
      const name = data.name;
      const viaQr = data.viaQr;
      const allPaid = data.items.length > 0 && data.items.every((it) => it.status === "Pago");
      const nonePaid = data.items.length > 0 && data.items.every((it) => it.status !== "Pago");
      let statusLabel = "Pendente";
      if (allPaid) {
        statusLabel = "Pago";
      } else if (!nonePaid) {
        statusLabel = "Parcial";
      }

      return {
        name,
        sum: data.sum,
        paidSum: data.paidSum,
        pendingSum: data.pendingSum,
        items: data.items,
        statusLabel,
        viaQr,
      };
    });

    if (searchFilter.trim()) {
      entries = entries.filter((e) => e.name.toLowerCase().includes(searchFilter.toLowerCase()));
    }

    return entries.sort((a, b) => b.sum - a.sum);
  }, [listaDetalhadaMes, searchFilter]);

  const totalGeralMes = useMemo(() => {
    return resumoMes.reduce((acc, item) => acc + item.sum, 0);
  }, [resumoMes]);

  const totalPendenteMes = useMemo(() => {
    return listaDetalhadaMes
      .filter((s) => s.status !== "Pago")
      .reduce((acc, item) => acc + Number(item.total), 0);
  }, [listaDetalhadaMes]);

  async function toggleEmployeeStatus(entry) {
    const person = entry.name;
    const newStatus = entry.statusLabel === "Pago" ? "Pendente" : "Pago";
    const ids = entry.items
      .filter((s) => (s.status === "Pago") !== (newStatus === "Pago"))
      .map((s) => s.id);
    await onBulkUpdate(ids, { status: newStatus }, newStatus === "Pago" ? `${person}: tudo marcado como pago.` : `${person}: voltou para pendente.`);
  }

  async function toggleIndividualItemStatus(saleItem) {
    const newStatus = saleItem.status === "Pago" ? "Pendente" : "Pago";
    await onUpdate(saleItem.id, { status: newStatus });
  }

  async function fecharMesGeral() {
    if (isMonthClosed) {
      alert("Este ciclo já está fechado.");
      return;
    }
    const ids = listaDetalhadaMes.filter((item) => item.status !== "Pago").map((item) => item.id);
    await onBulkUpdate(ids, { status: "Pago" }, `Ciclo fechado: ${ids.length} lançamento(s) marcados como pagos.`);
  }

  // Exportação PDF levando em conta o período de vigência
  function gerarPDF(filtroStatus = "todos") {
    setExportMenuOpen(false);

    let itensParaExportar = resumoMes;
    let labelFiltro = "Geral (Todos)";
    let sulfixoArquivo = "todos";

    if (filtroStatus === "pendentes") {
      itensParaExportar = resumoMes.filter((item) => item.pendingSum > 0);
      labelFiltro = "Apenas Pendentes";
      sulfixoArquivo = "pendentes";
    } else if (filtroStatus === "pagos") {
      itensParaExportar = resumoMes.filter((item) => item.statusLabel === "Pago");
      labelFiltro = "Apenas Pagos";
      sulfixoArquivo = "pagos";
    }

    if (itensParaExportar.length === 0) {
      alert(`Nenhum lançamento encontrado para a opção: ${labelFiltro}.`);
      return;
    }

    const { startDate, endDate } = getCycleBounds(selectedCycle, cycleStartDay);

    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(`Relatório - Vendas Empresa`, 14, 20);

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Ciclo: ${formatCycleLabel(selectedCycle)}`, 14, 26);
    doc.text(`Período Vigente: ${formatDatePt(startDate)} até ${formatDatePt(endDate)}`, 14, 32);
    doc.text(`Filtro: ${labelFiltro} | Gerado em: ${new Date().toLocaleDateString("pt-BR")}`, 14, 38);

    const dadosTabela = itensParaExportar.map((item) => [
      item.name,
      brl(item.sum),
      brl(item.paidSum),
      brl(item.pendingSum),
      item.statusLabel,
    ]);

    const totalExportadoGeral = itensParaExportar.reduce((acc, i) => acc + i.sum, 0);
    const totalExportadoPago = itensParaExportar.reduce((acc, i) => acc + i.paidSum, 0);
    const totalExportadoPendente = itensParaExportar.reduce((acc, i) => acc + i.pendingSum, 0);

    doc.autoTable({
      startY: 44,
      head: [["Funcionário / Cliente", "Total Geral", "Total Pago", "Total Pendente", "Status"]],
      body: dadosTabela,
      theme: "grid",
      headStyles: { fillColor: [201, 92, 112] },
      foot: [
        ["Total", brl(totalExportadoGeral), brl(totalExportadoPago), brl(totalExportadoPendente), ""],
      ],
      footStyles: { fillColor: [248, 250, 252], textColor: [30, 41, 59], fontStyle: "bold" },
    });

    doc.save(`vendas-empresa-${selectedCycle}-${sulfixoArquivo}.pdf`);
  }

  // Print (imagem PNG) dos devedores do ciclo, em ordem alfabética
  function gerarPrintDevedores() {
    setExportMenuOpen(false);

    const devedores = resumoMes
      .filter((item) => item.pendingSum > 0)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));

    if (devedores.length === 0) {
      alert("Ninguém com valor pendente neste ciclo.");
      return;
    }

    const { startDate, endDate } = getCycleBounds(selectedCycle, cycleStartDay);

    const W = 1080;
    const pad = 64;
    const headerH = 250;
    const rowH = 76;
    const footerH = 80;
    const H = headerH + devedores.length * rowH + footerH;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const font = (peso, tam) => `${peso} ${tam}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;

    // Fundo e cabeçalho
    ctx.fillStyle = "#fdf6f6";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = HEX.brand;
    ctx.fillRect(0, 0, W, 12);

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = HEX.brand;
    ctx.font = font(800, 52);
    ctx.fillText("Loove Doceria", pad, 100);

    ctx.fillStyle = HEX.ink;
    ctx.font = font(700, 34);
    ctx.fillText(`Valores em aberto · ${formatCycleLabel(selectedCycle)}`, pad, 156);

    ctx.fillStyle = HEX.muted;
    ctx.font = font(400, 26);
    ctx.fillText(`Período: ${formatDatePt(startDate)} a ${formatDatePt(endDate)} · ${devedores.length} pessoa(s)`, pad, 200);

    // Linhas
    let y = headerH;
    devedores.forEach((d, i) => {
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#fbeff1";
      ctx.fillRect(pad - 20, y, W - 2 * (pad - 20), rowH);

      const valor = brl(d.pendingSum);
      ctx.font = font(700, 32);
      const valorW = ctx.measureText(valor).width;

      ctx.font = font(500, 32);
      ctx.fillStyle = HEX.ink;
      let nome = `${i + 1}. ${d.name}`;
      const maxNome = W - 2 * pad - valorW - 40;
      if (ctx.measureText(nome).width > maxNome) {
        while (nome.length > 1 && ctx.measureText(nome + "…").width > maxNome) nome = nome.slice(0, -1);
        nome += "…";
      }
      ctx.fillText(nome, pad, y + 50);

      ctx.font = font(700, 32);
      ctx.fillStyle = HEX.brand;
      ctx.fillText(valor, W - pad - valorW, y + 50);

      y += rowH;
    });

    y += 30;

    ctx.fillStyle = HEX.muted;
    ctx.font = font(400, 22);
    ctx.fillText(`Gerado em ${new Date().toLocaleDateString("pt-BR")}`, pad, y + 20);

    const nomeArquivo = `devedores-${selectedCycle}.png`;
    canvas.toBlob(async (blob) => {
      if (!blob) {
        alert("Não foi possível gerar a imagem.");
        return;
      }
      const file = new File([blob], nomeArquivo, { type: "image/png" });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Devedores do mês" });
          return;
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeArquivo;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, "image/png");
  }

  function gerarPDFIndividual(item) {
    const doc = new jsPDF();
    const { startDate, endDate } = getCycleBounds(selectedCycle, cycleStartDay);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(83, 82, 237);
    doc.text("Loove Doceria", 14, 20);

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("Extrato Individual - Vendas Empresa", 14, 26);

    doc.setDrawColor(241, 245, 249);
    doc.line(14, 30, 196, 30);

    doc.setFontSize(15);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text(`Cliente: ${item.name}`, 14, 40);

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(`Ciclo: ${formatCycleLabel(selectedCycle)}`, 14, 47);
    doc.text(`Período Vigente: ${formatDatePt(startDate)} até ${formatDatePt(endDate)}`, 14, 53);
    doc.text(`Situação Geral: ${item.statusLabel} | Gerado em: ${new Date().toLocaleDateString("pt-BR")}`, 14, 59);

    const dadosTabela = (item.items || []).map((s) => {
      const itemQty = s.qty || 1;
      const productLabel = itemQty > 1 ? `${itemQty}x ${s.parsedProduct}` : s.parsedProduct;
      const statusText = s.status === "Pago" ? "Pago" : "Pendente";
      return [formatDatePt(s.date), productLabel, brl(s.total), statusText];
    });

    doc.autoTable({
      startY: 65,
      head: [["Data", "Item / Produto Comprado", "Valor", "Status do Item"]],
      body: dadosTabela,
      theme: "grid",
      headStyles: { fillColor: [201, 92, 112] },
      foot: [
        ["Total do Ciclo", "", brl(item.sum), ""],
        ["Total Pago", "", brl(item.paidSum), ""],
        ["Total Pendente", "", brl(item.pendingSum), ""],
      ],
      footStyles: { fillColor: [248, 250, 252], textColor: [30, 41, 59], fontStyle: "bold" },
    });

    const [ano, mesNum] = selectedCycle.split("-");
    const dataRef = new Date(Number(ano), Number(mesNum) - 1, 1);
    const nomeMes = dataRef.toLocaleDateString("pt-BR", { month: "long" }).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const safeClientName = item.name.toLowerCase().trim().replace(/\s+/g, "-").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    doc.save(`${safeClientName}_ciclo_${nomeMes}_${ano}.pdf`);
  }

  return (
    <div>
      {/* Modal de Configuração do Ciclo */}
      <Modal
        isOpen={isConfigCycleOpen}
        onClose={() => setIsConfigCycleOpen(false)}
        title="Configurar Ciclo Mensal das Vendas Empresa"
        maxWidth={460}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
            Defina o <b>dia de início do ciclo</b>. O fechamento irá do dia escolhido até o dia anterior no mês subsequente. Caso selecione um dia inexistente em meses com menos dias (ex: dia 31 em fevereiro ou abril), o sistema ajustará automaticamente para o último dia viável.
          </p>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-2)", marginBottom: 6 }}>
              Dia de início do ciclo (1 a 31)
            </div>
            <input
              type="number"
              min="1"
              max="31"
              value={tempCycleDay}
              onChange={(e) => setTempCycleDay(e.target.value)}
              style={{ ...inputStyle, width: "100%", boxSizing: "border-box", fontSize: 15 }}
            />
          </div>

          <div style={{ background: "var(--bg)", padding: "10px 14px", borderRadius: 10, border: "1px solid var(--line)", fontSize: 12, color: "var(--ink-2)" }}>
            💡 <b>Exemplo Atual:</b> Ciclo começando no dia <b>{Math.min(31, Math.max(1, parseInt(tempCycleDay) || 1))}</b> agrupa as vendas do dia {Math.min(31, Math.max(1, parseInt(tempCycleDay) || 1))} até o dia {(Math.min(31, Math.max(1, parseInt(tempCycleDay) || 1)) - 1) || 31} do mês seguinte.
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
            <button
              onClick={() => setIsConfigCycleOpen(false)}
              style={{
                background: "#ffffff",
                border: "1px solid var(--line)",
                borderRadius: 10,
                padding: "9px 16px",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--ink-2)",
                cursor: "pointer",
              }}
            >
              Cancelar
            </button>
            <button
              onClick={() => {
                onUpdateCycleStartDay(tempCycleDay);
                setIsConfigCycleOpen(false);
              }}
              style={{
                background: "var(--brand)",
                border: "none",
                borderRadius: 10,
                padding: "9px 18px",
                fontSize: 13,
                fontWeight: 600,
                color: "#ffffff",
                cursor: "pointer",
              }}
            >
              Salvar Configuração
            </button>
          </div>
        </div>
      </Modal>

      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24, gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 30, color: "var(--ink)", margin: 0 }}>Vendas Empresa</h2>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
            <span style={{ color: "var(--muted)", fontSize: 14 }}>Fiado dos funcionários, cobrado por ciclo</span>
            <button
              onClick={() => setIsConfigCycleOpen(true)}
              style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--brand-soft)", border: "none", color: "var(--brand)", padding: "5px 11px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              title="Alterar o dia de corte do ciclo mensal"
            >
              <SlidersHorizontal size={13} />
              <span>Ciclo começa dia {cycleStartDay}</span>
            </button>
          </div>
        </div>

        <div className="page-header-actions" style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ display: "flex", background: "var(--line-soft)", padding: 3, borderRadius: 12 }}>
            {[["mes", "Por ciclo"], ["dia", "Por dia"]].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setViewMode(key)}
                style={{
                  padding: "8px 14px",
                  borderRadius: 9,
                  border: "none",
                  background: viewMode === key ? "var(--surface)" : "transparent",
                  color: viewMode === key ? "var(--brand)" : "var(--muted)",
                  boxShadow: viewMode === key ? "var(--shadow-sm)" : "none",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {viewMode === "mes" && (
            <button
              onClick={fecharMesGeral}
              disabled={isMonthClosed || listaDetalhadaMes.length === 0}
              title="Marca todos os lançamentos do ciclo selecionado como pagos"
              style={{
                background: isMonthClosed ? "var(--ok-soft)" : "var(--ink)",
                color: isMonthClosed ? "var(--ok)" : "#ffffff",
                border: "none",
                borderRadius: 12,
                padding: "11px 16px",
                fontSize: 13,
                fontWeight: 700,
                cursor: isMonthClosed ? "default" : "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              {isMonthClosed ? <CheckCircle2 size={16} /> : <LockIcon size={15} />}
              {isMonthClosed ? "Ciclo fechado" : "Fechar ciclo"}
            </button>
          )}
        </div>
      </div>

      <div style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 22, marginBottom: 20, opacity: isMonthClosed ? 0.7 : 1, boxShadow: "var(--shadow-sm)" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span>{editingSaleId ? "Editar lançamento" : "Novo lançamento no fiado"}</span>
          {editingSaleId && (
            <button
              onClick={cancelEditSale}
              style={{ background: "transparent", border: "1px solid var(--line-strong)", color: "var(--muted)", borderRadius: 8, padding: "4px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
            >
              Cancelar Edição
            </button>
          )}
          {isMonthClosed && !editingSaleId && viewMode === "mes" && <span style={{ fontSize: 13, color: "var(--danger)", fontWeight: 600 }}>Ciclo Fechado (Lançamentos travados)</span>}
        </div>
        
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Pessoa</div>
              <input
                style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
                placeholder="Ex: Fabi, Débora, Duda"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                list="employees-list"
                disabled={isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle}
              />
              <datalist id="employees-list">
                {existingPeople.map((name, idx) => (
                  <option key={idx} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Produto (opcional)</div>
              <input
                style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
                placeholder="Ex: Pão Recheado, Cookie, Bolo"
                value={productName}
                onChange={(e) => handleProductChange(e.target.value)}
                list="products-list"
                disabled={isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle}
              />
              <datalist id="products-list">
                {products.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "120px 1fr 180px auto", gap: 12, alignItems: "end" }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Quantidade</div>
              <input
                style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
                type="number"
                min="1"
                step="1"
                value={qty}
                onChange={(e) => handleQtyChange(e.target.value)}
                disabled={isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle}
              />
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Valor Total (R$)</div>
              <input
                style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
                type="number"
                step="0.01"
                placeholder="0,00"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                disabled={isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle}
              />
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)", marginBottom: 6 }}>Data</div>
              <input
                style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle}
              />
            </div>

            <button
              onClick={submit}
              disabled={isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle}
              style={{
                background: isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle ? "var(--line-strong)" : "var(--brand)",
                color: "#ffffff",
                border: "none",
                borderRadius: 10,
                padding: "12px 24px",
                fontSize: 14,
                fontWeight: 600,
                cursor: isMonthClosed && getCycleForDate(date, cycleStartDay) === selectedCycle ? "not-allowed" : "pointer",
                height: 44,
              }}
            >
              {editingSaleId ? "Salvar Alterações" : "Adicionar"}
            </button>
          </div>
        </div>
      </div>

      {viewMode === "mes" ? (
        <div style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 22, boxShadow: "var(--shadow-sm)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
            <div className="filter-row" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <select
                style={{ ...inputStyle, minWidth: 260, background: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                value={selectedCycle}
                onChange={(e) => setSelectedCycle(e.target.value)}
              >
                {ciclosDisponiveis.map((cKey) => (
                  <option key={cKey} value={cKey}>{formatCycleLabel(cKey)}</option>
                ))}
              </select>

              <div style={{ position: "relative" }}>
                <Search size={16} color="var(--muted-2)" style={{ position: "absolute", left: 12, top: 14 }} />
                <input
                  style={{ ...inputStyle, paddingLeft: 36, width: 220, boxSizing: "border-box" }}
                  placeholder="Buscar funcionário..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                />
              </div>
            </div>

            <div className="filter-row" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div style={{ background: "var(--brand-soft)", color: "var(--brand)", padding: "10px 18px", borderRadius: 10, fontSize: 14, fontWeight: 600, border: "1px solid var(--line)" }}>
                Total Pendente: {brl(totalPendenteMes)} <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.8 }}>(Geral: {brl(totalGeralMes)})</span>
              </div>
              
              {resumoMes.length > 0 && (
                <div style={{ position: "relative" }} ref={exportMenuRef}>
                  <button
                    onClick={() => setExportMenuOpen(!exportMenuOpen)}
                    style={{
                      background: "var(--brand)",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: 10,
                      padding: "10px 18px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    Exportar PDF / Print
                    <ChevronDown size={14} />
                  </button>

                  {exportMenuOpen && (
                    <div
                      style={{
                        position: "absolute",
                        right: 0,
                        top: "100%",
                        marginTop: 6,
                        width: 210,
                        background: "#ffffff",
                        borderRadius: 12,
                        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)",
                        border: "1px solid var(--line)",
                        padding: "6px",
                        zIndex: 999,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      <button
                        onClick={() => gerarPDF("todos")}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "9px 12px",
                          borderRadius: 8,
                          border: "none",
                          background: "transparent",
                          color: "var(--ink)",
                          fontSize: 13,
                          fontWeight: 500,
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = "var(--line-soft)"}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                      >
                        <FileText size={15} color="var(--brand)" />
                        <span>Todos os lançamentos</span>
                      </button>

                      <button
                        onClick={() => gerarPDF("pendentes")}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "9px 12px",
                          borderRadius: 8,
                          border: "none",
                          background: "transparent",
                          color: "var(--danger)",
                          fontSize: 13,
                          fontWeight: 500,
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = "var(--danger-soft)"}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                      >
                        <Clock size={15} color="var(--danger)" />
                        <span>Apenas Pendentes</span>
                      </button>

                      <button
                        onClick={() => gerarPDF("pagos")}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "9px 12px",
                          borderRadius: 8,
                          border: "none",
                          background: "transparent",
                          color: "var(--ok)",
                          fontSize: 13,
                          fontWeight: 500,
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = "var(--ok-soft)"}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                      >
                        <CheckCircle2 size={15} color="var(--ok)" />
                        <span>Apenas Pagos</span>
                      </button>

                      <div style={{ height: 1, background: "var(--line)", margin: "4px 6px" }} />

                      <button
                        onClick={gerarPrintDevedores}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "9px 12px",
                          borderRadius: 8,
                          border: "none",
                          background: "transparent",
                          color: "var(--brand)",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = "var(--brand-soft)"}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                      >
                        <ImageIcon size={15} color="var(--brand)" />
                        <span>Print dos devedores (A–Z)</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {resumoMes.length === 0 && (
              <EmptyState text="Nenhuma venda registrada nesse ciclo mensal ainda ou funcionário não encontrado." />
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
              {resumoMes.map((item, index) => {
                const isExpanded = !!expandedCards[item.name];

                const badgeStyles = {
                  Pago: { bg: "var(--ok-soft)", color: "var(--ok)", icon: <CheckCircle2 size={12} /> },
                  Parcial: { bg: "var(--gold-soft)", color: "var(--gold)", icon: <Clock size={12} /> },
                  Pendente: { bg: "var(--danger-soft)", color: "var(--danger)", icon: <Clock size={12} /> },
                }[item.statusLabel];

                return (
                  <div key={index} className="card-interactive" style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 14, padding: "18px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <div style={{ fontWeight: 700, color: "var(--ink)", fontSize: 16 }}>{item.name}{item.viaQr && <QrBadge />}</div>
                          <span style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "3px 8px",
                            borderRadius: 6,
                            background: badgeStyles.bg,
                            color: badgeStyles.color,
                            display: "flex",
                            alignItems: "center",
                            gap: 4
                          }}>
                            {badgeStyles.icon}
                            {item.statusLabel}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>
                          Pago: <span style={{ color: "var(--ok)", fontWeight: 600 }}>{brl(item.paidSum)}</span> | Pendente: <span style={{ color: item.pendingSum > 0 ? "var(--danger)" : "var(--muted)", fontWeight: 600 }}>{brl(item.pendingSum)}</span>
                        </div>
                      </div>
                      <div style={{ fontWeight: 800, color: "var(--brand)", fontSize: 18, textAlign: "right" }}>
                        {brl(item.sum)}
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button
                          onClick={() => toggleEmployeeStatus(item)}
                          style={{
                            background: item.statusLabel === "Pago" ? "#ffffff" : "var(--ok-soft)",
                            color: item.statusLabel === "Pago" ? "var(--muted)" : "var(--ok)",
                            border: item.statusLabel === "Pago" ? "1px solid var(--line)" : "1px solid var(--ok-line)",
                            borderRadius: 10,
                            padding: "6px 12px",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          {item.statusLabel === "Pago" ? "Desfazer pagamento" : "✓ Recebi tudo"}
                        </button>

                        <button
                          onClick={() => gerarPDFIndividual(item)}
                          style={{
                            background: "var(--brand-soft)",
                            color: "var(--brand)",
                            border: "1px solid var(--line)",
                            borderRadius: 8,
                            padding: "6px 12px",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                          title="Exportar extrato individual em PDF"
                        >
                          <FileText size={14} /> Exportar PDF
                        </button>
                      </div>

                      <button
                        onClick={() => toggleExpand(item.name)}
                        style={{
                          background: "transparent",
                          color: "var(--brand)",
                          border: "none",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "4px 8px"
                        }}
                      >
                        {isExpanded ? "Ocultar compras ▲" : `Ver compras (${item.items.length}) ▼`}
                      </button>
                    </div>

                    {isExpanded && (
                      <div style={{ borderTop: "1px dashed var(--line)", marginTop: 12, paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--muted-2)", textTransform: "uppercase" }}>Lançamentos no ciclo:</div>
                        {item.items.map((s) => {
                          const itemQty = s.qty || 1;
                          const productLabel = itemQty > 1 ? `${itemQty}x ${s.parsedProduct}` : s.parsedProduct;
                          const isItemPaid = s.status === "Pago";

                          return (
                            <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "var(--ink-2)", background: isItemPaid ? "var(--bg)" : "transparent", padding: "4px 6px", borderRadius: 8 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
                                <button
                                  onClick={() => toggleIndividualItemStatus(s)}
                                  disabled={isMonthClosed}
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    cursor: isMonthClosed ? "not-allowed" : "pointer",
                                    padding: 0,
                                    display: "flex",
                                    alignItems: "center",
                                    color: isItemPaid ? "var(--ok)" : "var(--muted-2)",
                                  }}
                                  title={isItemPaid ? "Clique para marcar este item como Pendente" : "Clique para marcar este item como Pago"}
                                >
                                  {isItemPaid ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                                </button>
                                <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {formatDatePt(s.date)} — <span style={{ color: "var(--ink)", fontWeight: 500 }}>{productLabel}</span> — <b style={{ color: isItemPaid ? "var(--ok)" : "var(--ink)" }}>{brl(s.total)}</b>{s.source === "qr" && <QrBadge />}{s.pay_choice === "pix" && <PixBadge paid={s.status === "Pago"} auto={s.paid_via === "mercado_pago"} />}
                                </span>
                              </div>

                              {!isMonthClosed ? (
                                <div style={{ display: "flex", gap: 4, alignItems: "center", flexShrink: 0 }}>
                                  <button
                                    onClick={() => startEditSale(s)}
                                    style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--brand)", padding: 4, display: "flex", alignItems: "center" }}
                                    title="Editar lançamento"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    onClick={() => requestDelete(`${productLabel} (${brl(s.total)})`, () => onRemove(s.id), "Excluir Lançamento")}
                                    style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--line-strong)", padding: 4, display: "flex", alignItems: "center" }}
                                    title="Excluir lançamento"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ) : (
                                <span style={{ fontSize: 11, color: "var(--muted-2)" }}>Bloqueado</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 22, boxShadow: "var(--shadow-sm)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Calendar size={18} color="var(--brand)" />
                <input
                  type="date"
                  style={{ ...inputStyle, width: 180, fontWeight: 600, cursor: "pointer" }}
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                />
              </div>

              <div style={{ position: "relative" }}>
                <Search size={16} color="var(--muted-2)" style={{ position: "absolute", left: 12, top: 14 }} />
                <input
                  style={{ ...inputStyle, paddingLeft: 36, width: 220, boxSizing: "border-box" }}
                  placeholder="Buscar funcionário..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                />
              </div>
            </div>

            <div style={{ background: "var(--brand-soft)", color: "var(--brand)", padding: "10px 18px", borderRadius: 10, fontSize: 14, fontWeight: 600, border: "1px solid var(--line)" }}>
              Total Vendido no Dia: {brl(totalDia)} ({listaDetalhadaDia.length} lançamentos)
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {listaDetalhadaDia.length === 0 && (
              <EmptyState text="Nenhuma venda registrada nesta data." />
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
              {listaDetalhadaDia.map((s) => {
                const { person, product } = parseSaleTarget(s.product_name);
                const itemQty = s.qty || 1;
                const isPaid = s.status === "Pago";

                return (
                  <div key={s.id} className="card-interactive" style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 14, padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>{person}</div>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "2px 8px",
                          borderRadius: 6,
                          background: isPaid ? "var(--ok-soft)" : "var(--danger-soft)",
                          color: isPaid ? "var(--ok)" : "var(--danger)",
                        }}>
                          {isPaid ? "Pago" : "Pendente"}
                        </span>
                        {s.source === "qr" && <QrBadge />}{s.pay_choice === "pix" && <PixBadge paid={s.status === "Pago"} auto={s.paid_via === "mercado_pago"} />}
                      </div>
                      <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
                        {itemQty > 1 ? `${itemQty}x ` : ""}{product}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: isPaid ? "var(--ok)" : "var(--brand)" }}>
                        {brl(s.total)}
                      </span>

                      <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                        <button
                          onClick={() => toggleIndividualItemStatus(s)}
                          style={{
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            padding: 6,
                            color: isPaid ? "var(--ok)" : "var(--muted-2)",
                          }}
                          title={isPaid ? "Marcar como Pendente" : "Marcar como Pago"}
                        >
                          {isPaid ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                        </button>
                        <button
                          onClick={() => startEditSale(s)}
                          style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--brand)", padding: 6 }}
                          title="Editar lançamento"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => requestDelete(`Lançamento de ${person} (${brl(s.total)})`, () => onRemove(s.id), "Excluir Lançamento")}
                          style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--line-strong)", padding: 6 }}
                          title="Excluir lançamento"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
