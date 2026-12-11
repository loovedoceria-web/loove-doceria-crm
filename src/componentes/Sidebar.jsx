import {
  LayoutGrid,
  Cookie,
  ShoppingCart,
  Receipt,
  LogOut,
  Briefcase,
  Calculator,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  ClipboardList,
  X,
  CalendarClock,
  Users,
  MessageSquareHeart,
} from "lucide-react";


export function Sidebar({ view, setView, onLogout, isCollapsed, setIsCollapsed, isMobileOpen, onCloseMobile, pendingCount, feedbackUnread, avisosCount }) {
  const groups = [
    {
      title: "Visão geral",
      items: [
        { key: "dashboard", label: "Dashboard", icon: LayoutGrid },
        { key: "encomendas", label: "Encomendas", icon: ClipboardList },
        { key: "feedback", label: "Sugestões & Avaliações", icon: MessageSquareHeart, badge: feedbackUnread, badgeTitle: "Mensagens não lidas" },
      ],
    },
    {
      title: "Vendas",
      items: [
        { key: "empresa", label: "Vendas Empresa", icon: Briefcase, badge: pendingCount },
        { key: "cardapio", label: "Cardápio do dia", icon: CalendarClock },
        { key: "clientes", label: "Clientes & QR", icon: Users, badge: avisosCount, badgeTitle: "Pagamentos avisados para conferir no banco" },
        { key: "vendas", label: "Vendas Balcão", icon: ShoppingCart },
        { key: "produtos", label: "Produtos", icon: Cookie },
      ],
    },
    {
      title: "Financeiro",
      items: [
        { key: "gastos", label: "Gastos", icon: Receipt },
        { key: "precificacao", label: "Precificação", icon: Calculator },
        { key: "documentos", label: "Documentos", icon: FolderOpen },
      ],
    },
  ];

  return (
    <div
      className={`app-sidebar ${isMobileOpen ? "is-open" : ""}`}
      style={{
        width: isCollapsed ? 84 : 256,
        background: "var(--surface)",
        borderRight: "1px solid var(--line-soft)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: isCollapsed ? "22px 12px" : "22px 16px",
        position: "fixed",
        top: 0,
        bottom: 0,
        left: 0,
        transition: "width 0.3s ease-in-out, padding 0.3s ease-in-out",
        zIndex: 100,
        overflowY: "auto",
        boxSizing: "border-box",
      }}
    >
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: isCollapsed ? "center" : "space-between",
            marginBottom: 28,
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, overflow: "hidden" }}>
            <img src="/logo.png" alt="Loove" style={{ width: 42, height: 42, borderRadius: 14, objectFit: "cover", flexShrink: 0, boxShadow: "0 0 0 3px var(--brand-soft)" }} />
            {!isCollapsed && (
              <div style={{ whiteSpace: "nowrap" }}>
                <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 18, color: "var(--ink)", letterSpacing: "-0.3px" }}>Loove Doceria</div>
                <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 600, letterSpacing: "0.4px", textTransform: "uppercase" }}>Gestão & Vendas</div>
              </div>
            )}
          </div>

          <button
            className="collapse-toggle"
            onClick={() => setIsCollapsed(!isCollapsed)}
            style={{
              background: "var(--brand-soft)",
              border: "none",
              borderRadius: "50%",
              width: 26,
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "var(--brand)",
              position: isCollapsed ? "absolute" : "static",
              right: isCollapsed ? -22 : "auto",
              top: isCollapsed ? 8 : "auto",
              zIndex: 10,
            }}
            title={isCollapsed ? "Expandir menu" : "Recolher menu"}
          >
            {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>

          {isMobileOpen && (
            <button
              onClick={onCloseMobile}
              aria-label="Fechar menu"
              style={{ background: "transparent", border: "none", color: "var(--muted)", cursor: "pointer", padding: 4 }}
            >
              <X size={20} />
            </button>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {groups.map((group) => (
            <div key={group.title}>
              {!isCollapsed && (
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--muted-2)", textTransform: "uppercase", letterSpacing: "0.8px", padding: "0 14px", marginBottom: 6 }}>
                  {group.title}
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {group.items.map(({ key, label, icon: Icon, badge, badgeTitle }) => {
                  const isActive = view === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setView(key)}
                      className="sidebar-btn"
                      title={isCollapsed ? label : ""}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: isCollapsed ? "center" : "flex-start",
                        gap: 12,
                        width: "100%",
                        padding: isCollapsed ? "12px 0" : "10px 14px",
                        borderRadius: 12,
                        border: "none",
                        background: isActive ? "var(--brand-soft)" : undefined,
                        color: isActive ? "var(--brand)" : "var(--ink-2)",
                        fontSize: 14,
                        fontWeight: isActive ? 700 : 500,
                        cursor: "pointer",
                        textAlign: "left",
                        position: "relative",
                      }}
                    >
                      {isActive && !isCollapsed && (
                        <span style={{ position: "absolute", left: -16, top: 8, bottom: 8, width: 4, borderRadius: 4, background: "var(--brand)" }} />
                      )}
                      <Icon size={18} style={{ flexShrink: 0, color: isActive ? "var(--brand)" : "var(--muted)" }} />
                      {!isCollapsed && <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1 }}>{label}</span>}
                      {!isCollapsed && badge > 0 && (
                        <span title={badgeTitle || "Pessoas com valores em aberto"} style={{ fontSize: 11, fontWeight: 700, background: isActive ? "var(--brand)" : "var(--brand-soft)", color: isActive ? "#fff" : "var(--brand)", borderRadius: 999, padding: "2px 8px" }}>
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <button
        onClick={onLogout}
        title={isCollapsed ? "Sair da conta" : ""}
        className="sidebar-btn"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: isCollapsed ? "center" : "flex-start",
          gap: 10,
          background: "transparent",
          border: "1px solid var(--line-soft)",
          borderRadius: 12,
          padding: isCollapsed ? "11px 0" : "11px 14px",
          color: "var(--muted)",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          width: "100%",
          marginTop: 24,
        }}
      >
        <LogOut size={16} style={{ flexShrink: 0 }} />
        {!isCollapsed && <span style={{ whiteSpace: "nowrap" }}>Sair da conta</span>}
      </button>
    </div>
  );
}
