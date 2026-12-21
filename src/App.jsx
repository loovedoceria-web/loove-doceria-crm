import { useState, useEffect, useMemo } from "react";
import { Menu } from "lucide-react";
import { supabase } from "./supabaseClient";
import { brl } from "./utils/formatacao";
import {
  addDaysISO,
  addMonthsKey,
  formatMonthKey,
  getCycleForDate,
  todayISO,
} from "./utils/datas";
import { isEmpresaSale, personKey, splitPersonProduct } from "./utils/vendas";
import { SkeletonGrid, ToastContainer } from "./componentes/ui";
import { ConfirmDialog } from "./componentes/ConfirmDialog";
import { Sidebar } from "./componentes/Sidebar";
import { AuthScreen } from "./componentes/AuthScreen";
import { AvisosPagamento, PixAlerta, SinoPagamentos } from "./componentes/Notificacoes";
import { Dashboard } from "./abas/Dashboard";
import { Encomendas } from "./abas/Encomendas";
import { Produtos } from "./abas/Produtos";
import { Vendas } from "./abas/Vendas";
import { Gastos } from "./abas/Gastos";
import { CardapioDia } from "./abas/CardapioDia";
import { Clientes } from "./abas/Clientes";
import { VendasEmpresa } from "./abas/VendasEmpresa";
import { Precificacao } from "./abas/Precificacao";
import { Documentos } from "./abas/Documentos";
import { Feedbacks } from "./abas/Feedbacks";


// O Supabase devolve no máximo 1000 linhas por consulta. Esta função busca página por página
// para nunca "sumir" com vendas quando o histórico passar de 1000 lançamentos.
async function fetchAllRows(table, orderCol, ascending = false) {
  const pageSize = 1000;
  let from = 0;
  let all = [];
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order(orderCol, { ascending })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) return { data: all.length ? all : null, error };
    all = all.concat(data || []);
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  return { data: all, error: null };
}

export default function App() {
  const [view, setView] = useState("dashboard");
  const [session, setSession] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [feedbackUnread, setFeedbackUnread] = useState(0);
  const [avisosPix, setAvisosPix] = useState([]);
  const [pagamentosQr, setPagamentosQr] = useState([]); // sino: quem pagou a continha pelo QR (Pix confirmado)
  const [pixSaude, setPixSaude] = useState(null); // falhas recentes do Pix automático (Mercado Pago) // clientes que avisaram "Já paguei" no extrato do QR
  const [dataLoading, setDataLoading] = useState(false);

  // Configuração do Dia de Início do Ciclo (Persistente no localStorage)
  const [cycleStartDay, setCycleStartDay] = useState(() => {
    const saved = localStorage.getItem("loove_ciclo_start_day");
    return saved ? Math.min(31, Math.max(1, parseInt(saved, 10) || 1)) : 1;
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // O dia de corte agora fica salvo no banco (tabela app_settings), então vale igual
  // no computador e no celular. O localStorage continua como reserva.
  const updateCycleStartDay = async (newDay) => {
    const validDay = Math.min(31, Math.max(1, parseInt(newDay, 10) || 1));
    setCycleStartDay(validDay);
    localStorage.setItem("loove_ciclo_start_day", String(validDay));
    const { error } = await supabase
      .from("app_settings")
      .upsert({ key: "cycle_start_day", value: validDay, updated_at: new Date().toISOString() });
    if (error) {
      addToast("Ciclo salvo só neste aparelho (não foi possível salvar no banco).", "error");
    } else {
      addToast(`Ciclo configurado para iniciar todo dia ${validDay}.`);
    }
  };

  // Sistema de Toasts Modernos
  const [toasts, setToasts] = useState([]);

  function addToast(message, type = "success") {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }

  // Modal de Confirmação de Exclusão
  const [deleteConfirmation, setDeleteConfirmation] = useState({
    isOpen: false,
    title: "",
    itemName: "",
    onConfirm: null,
  });

  function requestDelete(itemName, onConfirm, title = "Excluir Item") {
    setDeleteConfirmation({
      isOpen: true,
      title,
      itemName,
      onConfirm: async () => {
        await onConfirm();
        setDeleteConfirmation((prev) => ({ ...prev, isOpen: false }));
      },
    });
  }

  function closeDeleteDialog() {
    setDeleteConfirmation({
      isOpen: false,
      title: "",
      itemName: "",
      onConfirm: null,
    });
  }

  useEffect(() => {
    let mounted = true;

    async function checkAuth() {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (mounted) {
        setSession(currentSession);
        setAuthChecked(true);
      }
    }

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (mounted) {
        setSession(newSession);
        setAuthChecked(true);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setProducts([]);
      setSales([]);
      setExpenses([]);
      setIngredients([]);
      setRecipes([]);
      setDocuments([]);
      setOrders([]);
      setCustomers([]);
      return;
    }
    (async () => {
      setDataLoading(true);
      try {
        const [p, s, g, ing, rec, doc, ord, cfg, cus] = await Promise.all([
          supabase.from("products").select("*").order("created_at", { ascending: false }),
          fetchAllRows("sales", "date", false),
          fetchAllRows("expenses", "date", false),
          supabase.from("ingredients").select("*").order("name"),
          supabase.from("recipes").select("*").order("created_at", { ascending: false }),
          supabase.from("documents").select("*").order("date", { ascending: false }),
          fetchAllRows("orders", "delivery_date", true),
          supabase.from("app_settings").select("value").eq("key", "cycle_start_day").maybeSingle(),
          supabase.from("customers").select("*").order("full_name"),
        ]);
        if (cus && cus.data) setCustomers(cus.data);
        supabase
          .from("payment_notices")
          .select("*")
          .eq("status", "pendente")
          .order("created_at", { ascending: false })
          .then(({ data }) => setAvisosPix(data || []));
        supabase
          .from("pix_charges")
          .select("status, raw_status, created_at")
          .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
          .order("created_at", { ascending: false })
          .limit(200)
          .then(({ data }) => setPixSaude(data || []));
        supabase
          .from("payment_alerts")
          .select("*")
          .order("paid_at", { ascending: false })
          .limit(60)
          .then(({ data }) => setPagamentosQr(data || []));
        supabase
          .from("feedback")
          .select("id", { count: "exact", head: true })
          .eq("read", false)
          .then(({ count }) => setFeedbackUnread(count || 0));
        if (cfg && cfg.data && cfg.data.value != null) {
          const dbDay = Math.min(31, Math.max(1, parseInt(cfg.data.value, 10) || 1));
          setCycleStartDay(dbDay);
          localStorage.setItem("loove_ciclo_start_day", String(dbDay));
        }
        if (p.data) setProducts(p.data);
        if (s.data) setSales(s.data);
        if (g.data) setExpenses(g.data);
        if (ing.data) setIngredients(ing.data);
        if (rec.data) setRecipes(rec.data);
        if (doc.data) setDocuments(doc.data);
        if (ord.data) setOrders(ord.data);
      } catch (err) {
        console.error("Erro ao carregar dados:", err);
        addToast("Erro ao carregar dados.", "error");
      }
      setDataLoading(false);
    })();
  }, [session]);

  // Tempo real: quando alguém registra pelo QR, a venda aparece sem recarregar a página
  useEffect(() => {
    if (!session) return;
    const channel = supabase
      .channel("vendas-qr")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sales" }, (payload) => {
        const nova = payload.new;
        if (!nova || !nova.id) return;
        setSales((prev) => (prev.some((x) => x.id === nova.id) ? prev : [nova, ...prev].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))));
        if (nova.source === "qr") {
          const { person, product } = splitPersonProduct(nova.product_name);
          addToast(`${nova.pay_choice === "pix" ? "Pix pelo QR (confira no banco)" : "Nova compra pelo QR"}: ${person.split(" ")[0]} — ${nova.qty > 1 ? nova.qty + "x " : ""}${product}`);
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "payment_notices" }, (payload) => {
        const a = payload.new;
        if (!a || !a.id) return;
        setAvisosPix((prev) => (prev.some((x) => x.id === a.id) ? prev : [a, ...prev]));
        const ids = new Set(a.sale_ids || []);
        setSales((prev) => prev.map((s) => (ids.has(s.id) ? { ...s, pay_choice: "pix" } : s)));
        // Pix escolhido na compra já gera o aviso de "nova compra"; aqui só o "Já paguei" do extrato
        if (a.origem !== "compra") addToast(`💰 ${(a.customer_name || "Cliente").split(" ")[0]} avisou que pagou ${brl(a.amount)} no Pix. Confira no banco!`);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "feedback" }, (payload) => {
        const f = payload.new;
        if (!f || !f.id) return;
        setFeedbackUnread((n) => n + 1);
        const quem = (f.customer_name || "Cliente").split(" ")[0];
        addToast(f.kind === "avaliacao" ? `Nova avaliação de ${quem}: ${"★".repeat(f.rating || 0)}` : `Nova sugestão de ${quem}`);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "payment_alerts" }, (payload) => {
        const n = payload.new;
        if (!n || !n.id) return;
        setPagamentosQr((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev]));
        const ids = new Set(n.sale_ids || []);
        if (ids.size) setSales((prev) => prev.map((s) => (ids.has(s.id) ? { ...s, status: "Pago", pay_choice: "pix" } : s)));
        setAvisosPix((prev) => prev.filter((a) => !(a.sale_ids || []).some((id) => ids.has(id))));
        addToast(`🔔 ${(n.customer_name || "Cliente").split(" ")[0]} pagou ${brl(n.amount)} da continha pelo QR!`);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "customers" }, (payload) => {
        const c = payload.new;
        if (c && c.id) setCustomers((prev) => (prev.some((x) => x.id === c.id) ? prev : [...prev, c].sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"))));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  // Aviso "Já paguei": caiu no banco → dá baixa em tudo; não caiu → volta para em aberto
  async function resolverAvisoPix(aviso, caiu) {
    const ids = aviso.sale_ids || [];
    const nome = (aviso.customer_name || "Cliente").split(" ")[0];
    const ok = caiu
      ? await bulkUpdateSales(ids, { status: "Pago" }, `${nome}: pagamento de ${brl(aviso.amount)} confirmado!`)
      : await bulkUpdateSales(ids, { pay_choice: null }, `${nome}: voltou para em aberto.`);
    if (!ok && ids.length) return;
    const { error } = await supabase
      .from("payment_notices")
      .update({ status: caiu ? "confirmado" : "recusado", resolved_at: new Date().toISOString() })
      .eq("id", aviso.id);
    if (error) return addToast("Erro ao fechar o aviso: " + error.message, "error");
    setAvisosPix((prev) => prev.filter((x) => x.id !== aviso.id));
  }

  // Sino: marcar notificações de pagamento como lidas
  async function marcarPagamentosLidos(ids) {
    if (!ids.length) return;
    const set = new Set(ids);
    setPagamentosQr((prev) => prev.map((x) => (set.has(x.id) ? { ...x, read: true } : x)));
    const { error } = await supabase.from("payment_alerts").update({ read: true }).in("id", ids);
    if (error) addToast("Erro ao marcar como lida: " + error.message, "error");
  }

  async function saveCustomer(id, payload) {
    if (!session) return false;
    const query = id
      ? supabase.from("customers").update(payload).eq("id", id).select().single()
      : supabase.from("customers").insert({ ...payload, source: "crm" }).select().single();
    const { data, error } = await query;
    if (error) {
      const msg = error.message.includes("customers_phone_key") ? "Já existe um cliente com esse telefone." : error.message;
      addToast("Erro ao salvar cliente: " + msg, "error");
      return false;
    }
    setCustomers((prev) => {
      const list = id ? prev.map((c) => (c.id === id ? data : c)) : [...prev, data];
      return list.sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"));
    });
    addToast(id ? "Cliente atualizado!" : "Cliente cadastrado!");
    return true;
  }

  async function removeCustomer(id) {
    if (!session) return;
    const { data, error } = await supabase.from("customers").delete().eq("id", id).select("id");
    if (error) {
      const msg = error.code === "23503"
        ? "esse cliente ainda tem registros ligados a ele (compras, avisos de Pix ou avaliações)."
        : error.message;
      addToast("Não deu para excluir: " + msg, "error");
      return;
    }
    if (!data || data.length === 0) {
      addToast("O banco não permitiu excluir este cliente (falta permissão de exclusão na tabela customers).", "error");
      return;
    }
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    addToast("Cliente excluído.");
  }

  async function addProduct(product) {
    if (!session) return false;
    const { data, error } = await supabase.from("products").insert(product).select().single();
    if (error) {
      addToast("Erro ao salvar produto: " + error.message, "error");
      return false;
    }
    if (data) {
      setProducts((prev) => [data, ...prev]);
      addToast("Produto cadastrado com sucesso!");
      return true;
    }
  }

  async function updateProduct(id, product) {
    if (!session) return false;
    const { data, error } = await supabase.from("products").update(product).eq("id", id).select().single();
    if (error) {
      addToast("Erro ao atualizar produto: " + error.message, "error");
      return false;
    }
    if (data) {
      setProducts((prev) => prev.map((p) => (p.id === id ? data : p)));
      addToast("Produto atualizado com sucesso!");
      return true;
    }
  }

  async function removeProduct(id) {
    if (!session) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (!error) {
      setProducts((prev) => prev.filter((p) => p.id !== id));
      addToast("Produto excluído.");
    } else {
      addToast("Erro ao excluir: " + error.message, "error");
    }
  }

  async function addSale(sale) {
    if (!session) return false;
    if (Number(sale.total) < 0) {
      addToast("Valor inválido.", "error");
      return false;
    }
    const { data, error } = await supabase.from("sales").insert(sale).select().single();
    if (error) {
      addToast("Erro ao salvar venda: " + error.message, "error");
      return false;
    }
    if (data) {
      setSales((prev) => [data, ...prev].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)));
      addToast("Venda registrada com sucesso!");
      return true;
    }
  }

  async function removeSale(id) {
    if (!session) return;
    const { error } = await supabase.from("sales").delete().eq("id", id);
    if (!error) {
      setSales((prev) => prev.filter((s) => s.id !== id));
      addToast("Lançamento de venda excluído.");
    } else {
      addToast("Erro ao excluir venda: " + error.message, "error");
    }
  }

  async function updateSale(id, updates) {
    if (!session) return false;
    const { data, error } = await supabase.from("sales").update(updates).eq("id", id).select().single();
    if (error) {
      addToast("Erro ao atualizar venda: " + error.message, "error");
      return false;
    }
    if (data) {
      setSales((prev) => prev.map((s) => (s.id === id ? data : s)));
      addToast("Venda atualizada com sucesso!");
      return true;
    }
  }

  // Atualiza vários lançamentos de uma vez (usado em "Fechar ciclo" e "Marcar todos como pagos")
  async function bulkUpdateSales(ids, updates, successMessage) {
    if (!session || !ids.length) return false;
    const { data, error } = await supabase.from("sales").update(updates).in("id", ids).select();
    if (error) {
      addToast("Erro ao atualizar lançamentos: " + error.message, "error");
      return false;
    }
    const byId = new Map((data || []).map((d) => [d.id, d]));
    setSales((prev) => prev.map((s) => byId.get(s.id) || s));
    addToast(successMessage || `${ids.length} lançamento(s) atualizado(s).`);
    return true;
  }

  async function updateExpense(id, updates) {
    if (!session) return false;
    if (Number(updates.value) < 0) {
      addToast("Valor de gasto inválido.", "error");
      return false;
    }
    const { data, error } = await supabase.from("expenses").update(updates).eq("id", id).select().single();
    if (error) {
      addToast("Erro ao atualizar gasto: " + error.message, "error");
      return false;
    }
    if (data) {
      setExpenses((prev) => prev.map((g) => (g.id === id ? data : g)).sort((a, b) => (a.date < b.date ? 1 : -1)));
      addToast("Gasto atualizado!");
      return true;
    }
  }

  async function addExpense(expense) {
    if (!session) return false;
    if (Number(expense.value) < 0) {
      addToast("Valor de gasto inválido.", "error");
      return false;
    }
    const { data, error } = await supabase.from("expenses").insert(expense).select().single();
    if (error) {
      addToast("Erro ao salvar gasto: " + error.message, "error");
      return false;
    }
    if (data) {
      setExpenses((prev) => [data, ...prev].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)));
      addToast("Gasto registrado com sucesso!");
      return true;
    }
  }

  async function removeExpense(id) {
    if (!session) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (!error) {
      setExpenses((prev) => prev.filter((g) => g.id !== id));
      addToast("Gasto excluído.");
    } else {
      addToast("Erro ao excluir gasto: " + error.message, "error");
    }
  }

  async function addIngredient(ing) {
    if (!session) return false;
    const { data, error } = await supabase.from("ingredients").insert(ing).select().single();
    if (error) {
      addToast("Erro ao salvar ingrediente: " + error.message, "error");
      return false;
    }
    if (data) {
      setIngredients((prev) => [...prev, data]);
      addToast("Ingrediente cadastrado com sucesso!");
      return true;
    }
  }

  async function updateIngredient(id, ing) {
    if (!session) return false;
    const { data, error } = await supabase.from("ingredients").update(ing).eq("id", id).select().single();
    if (error) {
      addToast("Erro ao atualizar ingrediente: " + error.message, "error");
      return false;
    }
    if (data) {
      setIngredients((prev) => prev.map((i) => (i.id === id ? data : i)));
      addToast("Ingrediente atualizado!");
      return true;
    }
  }

  async function removeIngredient(id) {
    if (!session) return;
    const { error } = await supabase.from("ingredients").delete().eq("id", id);
    if (!error) {
      setIngredients((prev) => prev.filter((i) => i.id !== id));
      addToast("Ingrediente excluído.");
    } else {
      addToast("Erro ao excluir ingrediente: " + error.message, "error");
    }
  }

  async function addRecipe(rec) {
    if (!session) return false;
    const { data, error } = await supabase.from("recipes").insert(rec).select().single();
    if (error) {
      addToast("Erro ao salvar receita: " + error.message, "error");
      return false;
    }
    if (data) {
      setRecipes((prev) => [data, ...prev]);
      addToast("Ficha técnica cadastrada!");
      return true;
    }
  }

  async function updateRecipe(id, rec) {
    if (!session) return false;
    const { data, error } = await supabase.from("recipes").update(rec).eq("id", id).select().single();
    if (error) {
      addToast("Erro ao atualizar receita: " + error.message, "error");
      return false;
    }
    if (data) {
      setRecipes((prev) => prev.map((r) => (r.id === id ? data : r)));
      addToast("Ficha técnica atualizada!");
      return true;
    }
  }

  async function removeRecipe(id) {
    if (!session) return;
    const { error } = await supabase.from("recipes").delete().eq("id", id);
    if (!error) {
      setRecipes((prev) => prev.filter((r) => r.id !== id));
      addToast("Ficha técnica excluída.");
    } else {
      addToast("Erro ao excluir: " + error.message, "error");
    }
  }

  async function addDocument(doc) {
    if (!session) return false;
    const { data, error } = await supabase.from("documents").insert(doc).select().single();
    if (error) {
      addToast("Erro ao salvar documento: " + error.message, "error");
      return false;
    }
    if (data) {
      setDocuments((prev) => [data, ...prev]);
      addToast("Documento enviado com sucesso!");
      return true;
    }
  }

  async function removeDocument(id) {
    if (!session) return;
    const { error } = await supabase.from("documents").delete().eq("id", id);
    if (!error) {
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      addToast("Documento excluído.");
    } else {
      addToast("Erro ao excluir documento: " + error.message, "error");
    }
  }

  async function addOrder(order) {
    if (!session) return false;
    const { data, error } = await supabase.from("orders").insert(order).select().single();
    if (error) {
      addToast("Erro ao salvar encomenda: " + error.message, "error");
      return false;
    }
    if (data) {
      setOrders((prev) => {
        const newList = [...prev, data];
        return newList.sort((a, b) => new Date(a.delivery_date) - new Date(b.delivery_date));
      });
      addToast("Encomenda cadastrada!");
      return true;
    }
  }

  async function updateOrder(id, order) {
    if (!session) return false;
    const { data, error } = await supabase.from("orders").update(order).eq("id", id).select().single();
    if (error) {
      addToast("Erro ao atualizar encomenda: " + error.message, "error");
      return false;
    }
    if (data) {
      setOrders((prev) => {
        const newList = prev.map((o) => (o.id === id ? data : o));
        return newList.sort((a, b) => new Date(a.delivery_date) - new Date(b.delivery_date));
      });
      addToast("Encomenda atualizada!");
      return true;
    }
  }

  async function removeOrder(id) {
    if (!session) return;
    const { error } = await supabase.from("orders").delete().eq("id", id);
    if (!error) {
      setOrders((prev) => prev.filter((o) => o.id !== id));
      addToast("Encomenda excluída.");
    } else {
      addToast("Erro ao excluir: " + error.message, "error");
    }
  }

  const today = todayISO();

  const metrics = useMemo(() => {
    const sum = (list, field = "total") => list.reduce((acc, x) => acc + Number(x[field] || 0), 0);
    const pct = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

    const monthKey = today.slice(0, 7);
    const prevMonthKey = addMonthsKey(monthKey, -1);
    const dayOfMonth = Number(today.slice(8, 10));
    const yesterday = addDaysISO(today, -1);

    // Mesmo período do mês passado (ex.: dia 1 a 18), para a comparação ser justa
    const inPrevMonthSamePeriod = (d) => d && d.slice(0, 7) === prevMonthKey && Number(d.slice(8, 10)) <= dayOfMonth;

    const vendasHojeList = sales.filter((s) => s.date === today);
    const vendasHoje = sum(vendasHojeList);
    const vendasHojeEmpresa = sum(vendasHojeList.filter(isEmpresaSale));
    const vendasOntem = sum(sales.filter((s) => s.date === yesterday));

    const vendasMesList = sales.filter((s) => s.date && s.date.slice(0, 7) === monthKey);
    const faturamentoMes = sum(vendasMesList);
    const faturamentoEmpresaMes = sum(vendasMesList.filter(isEmpresaSale));
    const faturamentoMesAnterior = sum(sales.filter((s) => inPrevMonthSamePeriod(s.date)));

    const gastosMes = sum(expenses.filter((g) => g.date && g.date.slice(0, 7) === monthKey), "value");
    const gastosMesAnterior = sum(expenses.filter((g) => inPrevMonthSamePeriod(g.date)), "value");

    const lucroMes = faturamentoMes - gastosMes;
    const lucroMesAnterior = faturamentoMesAnterior - gastosMesAnterior;

    // Produto mais vendido no mês (balcão + empresa)
    const counts = {};
    vendasMesList.forEach((s) => {
      const name = isEmpresaSale(s) ? splitPersonProduct(s.product_name).product : s.product_name;
      if (!name || name === "Venda Empresa" || name === "Item Geral") return;
      const key = name.trim();
      counts[key] = (counts[key] || 0) + Number(s.qty || 1);
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];

    // A receber das Vendas Empresa: ciclo atual + ciclos anteriores ainda em aberto
    const currentCycleKey = getCycleForDate(today, cycleStartDay);
    const pendentes = sales.filter((s) => isEmpresaSale(s) && s.status !== "Pago");
    const aReceberCiclo = sum(pendentes.filter((s) => getCycleForDate(s.date, cycleStartDay) === currentCycleKey));
    const aReceberTotal = sum(pendentes);

    // Quem mais deve (todos os ciclos)
    const devedoresMap = {};
    pendentes.forEach((s) => {
      const { person } = splitPersonProduct(s.product_name);
      const k = s.customer_id || personKey(person);
      if (!devedoresMap[k]) devedoresMap[k] = { name: person, total: 0, count: 0, oldest: s.date };
      devedoresMap[k].total += Number(s.total);
      devedoresMap[k].count += 1;
      if (s.date < devedoresMap[k].oldest) devedoresMap[k].oldest = s.date;
    });
    const devedores = Object.values(devedoresMap).sort((a, b) => b.total - a.total);

    return {
      vendasHoje,
      vendasHojeEmpresa,
      variacaoHoje: pct(vendasHoje, vendasOntem),
      faturamentoMes,
      faturamentoEmpresaMes,
      variacaoFaturamento: pct(faturamentoMes, faturamentoMesAnterior),
      gastosMes,
      variacaoGastos: pct(gastosMes, gastosMesAnterior),
      lucroMes,
      variacaoLucro: lucroMesAnterior > 0 ? ((lucroMes - lucroMesAnterior) / lucroMesAnterior) * 100 : null,
      maisVendidoNome: top ? top[0] : "—",
      maisVendidoQtd: top ? `${top[1]} un. no mês` : "Nenhuma venda no mês",
      aReceberTotal,
      aReceberCiclo,
      aReceberAnteriores: aReceberTotal - aReceberCiclo,
      devedores,
      monthLabel: formatMonthKey(monthKey),
    };
  }, [sales, expenses, today, cycleStartDay]);

  const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const shellStyle = {
    minHeight: "100vh",
    background: "var(--bg)",
    fontFamily: "var(--font-body)",
    display: "flex",
    flexDirection: "column",
  };

  const mainContentStyle = {
    flex: 1,
    marginLeft: isSidebarCollapsed ? 84 : 256,
    padding: "34px 44px 56px",
    maxWidth: 1320,
    boxSizing: "border-box",
    transition: "margin-left 0.3s ease-in-out",
  };

  function navigate(nextView) {
    setView(nextView);
    setMobileMenuOpen(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (!authChecked) {
    return <div style={shellStyle} />;
  }

  if (!session) {
    return (
      <div className="auth-shell" style={{ minHeight: "100vh", background: "radial-gradient(900px 500px at 50% -10%, rgba(201,92,112,0.16), transparent 70%), var(--bg)", display: "flex", justifyContent: "center", alignItems: "center", padding: 20 }}>
        <div style={{ width: "100%", maxWidth: 420 }}>
          <AuthScreen addToast={addToast} />
        </div>
      </div>
    );
  }

  return (
    <div style={shellStyle} className="app-shell">
      <style>{`
        button, a, .card-interactive, .sidebar-btn {
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
        }

        .card-interactive {
          cursor: pointer;
        }

        .card-interactive:hover {
          transform: translateY(-2px) !important;
          box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.04) !important;
        }

        button:hover {
          filter: brightness(0.96);
        }

        button:active {
          transform: translateY(0);
        }

        .sidebar-btn {
          background-color: transparent;
        }

        .sidebar-btn:hover {
          background-color: var(--line-soft);
          color: var(--brand) !important;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: .5; }
        }
        .animate-pulse {
          animation: pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
      `}</style>

      {/* Container de Toasts Flutuantes */}
      <ToastContainer toasts={toasts} />

      {/* Modal de Confirmação de Exclusão */}
      <ConfirmDialog
        isOpen={deleteConfirmation.isOpen}
        title={deleteConfirmation.title}
        itemName={deleteConfirmation.itemName}
        onConfirm={deleteConfirmation.onConfirm}
        onCancel={closeDeleteDialog}
      />

      {/* Barra superior que só aparece no celular */}
      <div className="mobile-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <img src="/logo.png" alt="Loove" style={{ width: 34, height: 34, borderRadius: 10, objectFit: "cover" }} />
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 17, color: "var(--ink)" }}>Loove Doceria</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <SinoPagamentos itens={pagamentosQr} onLer={marcarPagamentosLidos} onAbrirClientes={() => navigate("clientes")} />
        <button
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Abrir menu"
          style={{ background: "var(--brand-soft)", border: "none", borderRadius: 12, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--brand)", cursor: "pointer" }}
        >
          <Menu size={20} />
        </button>
        </div>
      </div>
      <div className={`sidebar-backdrop ${mobileMenuOpen ? "is-open" : ""}`} onClick={() => setMobileMenuOpen(false)} />

      <Sidebar
        view={view}
        setView={navigate}
        onLogout={() => supabase.auth.signOut()}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        isMobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingCount={metrics.devedores.length}
        feedbackUnread={feedbackUnread}
        avisosCount={avisosPix.length}
      />

      <div style={mainContentStyle} className="app-main">
        <div className="sino-desktop">
          <SinoPagamentos itens={pagamentosQr} onLer={marcarPagamentosLidos} onAbrirClientes={() => navigate("clientes")} />
        </div>
        {dataLoading ? (
          <SkeletonGrid />
        ) : (
          <div key={view} className="page-enter">
            {["dashboard", "empresa", "clientes"].includes(view) && (
              <>
                <PixAlerta cobrancas={pixSaude} />
                <AvisosPagamento avisos={avisosPix} onResolver={resolverAvisoPix} />
              </>
            )}
            {view === "dashboard" && (
              <Dashboard
                dataFormatada={dataFormatada}
                metrics={metrics}
                sales={sales}
                orders={orders}
                products={products}
                setView={navigate}
              />
            )}
            {view === "encomendas" && (
              <Encomendas 
                orders={orders} 
                onAdd={addOrder} 
                onUpdate={updateOrder} 
                onRemove={removeOrder} 
                requestDelete={requestDelete} 
                setView={setView} 
              />
            )}
            {view === "produtos" && (
              <Produtos 
                products={products} 
                ingredients={ingredients} 
                onAdd={addProduct} 
                onUpdate={updateProduct} 
                onRemove={removeProduct} 
                requestDelete={requestDelete} 
                setView={setView} 
              />
            )}
            {view === "vendas" && (
              <Vendas
                products={products}
                sales={sales}
                onAdd={addSale}
                onUpdate={updateSale}
                onRemove={removeSale}
                requestDelete={requestDelete}
                setView={setView}
              />
            )}
            {view === "gastos" && (
              <Gastos
                expenses={expenses}
                onAdd={addExpense}
                onUpdate={updateExpense}
                onRemove={removeExpense}
                requestDelete={requestDelete}
                setView={setView}
              />
            )}
            {view === "empresa" && (
              <VendasEmpresa
                sales={sales}
                products={products}
                onAdd={addSale}
                onRemove={removeSale}
                onUpdate={updateSale}
                onBulkUpdate={bulkUpdateSales}
                customers={customers}
                requestDelete={requestDelete}
                cycleStartDay={cycleStartDay}
                onUpdateCycleStartDay={updateCycleStartDay}
              />
            )}
            {view === "precificacao" && (
              <Precificacao
                ingredients={ingredients}
                recipes={recipes}
                onAddIng={addIngredient}
                onRemoveIng={removeIngredient}
                onUpdateIng={updateIngredient}
                onAddRec={addRecipe}
                onRemoveRec={removeRecipe}
                onUpdateRec={updateRecipe}
                requestDelete={requestDelete}
              />
            )}
            {view === "cardapio" && <CardapioDia products={products} setView={navigate} addToast={addToast} />}
            {view === "clientes" && (
              <Clientes
                customers={customers}
                avisosPix={avisosPix}
                sales={sales}
                cycleStartDay={cycleStartDay}
                onSave={saveCustomer}
                onDelete={removeCustomer}
                requestDelete={requestDelete}
                onBulkUpdate={bulkUpdateSales}
                setView={navigate}
              />
            )}
            {view === "feedback" && (
              <Feedbacks addToast={addToast} requestDelete={requestDelete} onUnreadChange={setFeedbackUnread} />
            )}
            {view === "documentos" && (
              <Documentos
                documents={documents}
                expenses={expenses}
                onAdd={addDocument}
                onRemove={removeDocument}
                requestDelete={requestDelete}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
