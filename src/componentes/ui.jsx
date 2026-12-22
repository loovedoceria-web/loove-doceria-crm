import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  MoreHorizontal,
  Trash2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Pencil,
  AlertTriangle,
  X,
} from "lucide-react";
import { addMonthsKey, formatMonthKey } from "../utils/datas";
import { iconBtnStyle } from "./estilos";


// ─── COMPONENTE DE TOASTS FLUTUANTES ───────────────────────────────────────────
export function ToastContainer({ toasts }) {
  if (toasts.length === 0) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        right: 24,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        zIndex: 99999,
        pointerEvents: "none",
      }}
    >
      {toasts.map((t) => {
        const isError = t.type === "error";
        return (
          <div
            key={t.id}
            style={{
              background: isError ? "var(--danger)" : "var(--ok)",
              color: "#ffffff",
              padding: "12px 20px",
              borderRadius: 12,
              fontWeight: 600,
              fontSize: 14,
              boxShadow: "0 10px 15px -3px rgba(0,0,0,0.15)",
              display: "flex",
              alignItems: "center",
              gap: 8,
              pointerEvents: "auto",
              animation: "slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {isError ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
            <span>{t.message}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── SKELETON LOADING ELEGANTE ──────────────────────────────────────────────────
export function SkeletonGrid() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }} className="animate-pulse">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ height: 32, width: 220, background: "var(--line)", borderRadius: 8 }} />
        <div style={{ height: 38, width: 140, background: "var(--line)", borderRadius: 10 }} />
      </div>
      <div className="grid-2-mobile" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} style={{ height: 125, background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 16, padding: 20 }}>
            <div style={{ height: 12, width: "50%", background: "var(--line-soft)", borderRadius: 4, marginBottom: 16 }} />
            <div style={{ height: 28, width: "80%", background: "var(--line)", borderRadius: 6 }} />
          </div>
        ))}
      </div>
      <div style={{ height: 320, background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 22, boxShadow: "var(--shadow-sm)" }} />
    </div>
  );
}

// ─── MODAL GENÉRICO E REUTILIZÁVEL ─────────────────────────────────────────────
export function Modal({ isOpen, onClose, title, children, maxWidth = 580 }) {
  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(58, 36, 40, 0.42)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9998,
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: 20,
          padding: 28,
          maxWidth,
          width: "100%",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.15)",
          border: "1px solid var(--line-soft)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "var(--ink)" }}>{title}</h3>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--muted-2)", cursor: "pointer", padding: 12, margin: -8 }} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Ações de um item (editar, excluir...). No computador são ícones; no celular viram um
// botão "⋯" que abre as opções embaixo da tela, com nome e espaço para o dedo.
// acoes: [{ label, icon: Componente, color, onClick }]
export function Acoes({ titulo, acoes }) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    const fechar = (e) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberto]);
  const lista = acoes.filter(Boolean);
  if (!lista.length) return null;
  return (
    <div style={{ flexShrink: 0 }}>
      <div className="acoes-icones">
        {lista.map(({ label, icon: Icon, color, onClick }) => (
          <button key={label} onClick={onClick} style={iconBtnStyle(color || "var(--muted)")} title={label} aria-label={label}>
            <Icon size={16} />
          </button>
        ))}
      </div>
      <div className="acoes-menu">
        <button className="btn-icone" onClick={() => setAberto(true)} style={iconBtnStyle("var(--ink-2)")} aria-label={`Opções de ${titulo}`} aria-haspopup="dialog">
          <MoreHorizontal size={20} />
        </button>
      </div>
      {aberto &&
        createPortal(
          <div className="acoes-folha-fundo" onClick={() => setAberto(false)}>
            <div className="acoes-folha" role="dialog" aria-modal="true" aria-label={`Opções de ${titulo}`} onClick={(e) => e.stopPropagation()}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", padding: "0 12px 10px" }}>{titulo}</div>
              {lista.map(({ label, icon: Icon, color, onClick }) => (
                <button key={label} style={{ color: color || "var(--ink)" }} onClick={() => { setAberto(false); onClick(); }}>
                  <Icon size={20} /> {label}
                </button>
              ))}
              <button style={{ justifyContent: "center", color: "var(--ink-2)", background: "var(--line-soft)", marginTop: 8 }} onClick={() => setAberto(false)}>
                Cancelar
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export function Card({ largo, label, value, subValue, tooltip, icon, iconBg, valueColor, comparison, onClick, highlight }) {
  return (
    <div
      className={`card-interactive ${largo ? "card-largo" : ""}`}
      title={tooltip || ""}
      onClick={onClick}
      style={{
        background: highlight ? "linear-gradient(135deg, var(--brand-hover) 0%, var(--brand) 100%)" : "var(--surface)",
        border: highlight ? "none" : "1px solid var(--line-soft)",
        borderRadius: 20,
        padding: "20px 22px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 10,
        minHeight: 138,
        cursor: onClick ? "pointer" : "default",
        color: highlight ? "#fff" : "inherit",
        minWidth: 0,
      }}
    >
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12, gap: 8 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: highlight ? "rgba(255,255,255,0.85)" : "var(--muted)", textTransform: "uppercase", letterSpacing: "0.6px" }}>{label}</span>
          <div style={{ width: 36, height: 36, borderRadius: 12, background: highlight ? "rgba(255,255,255,0.2)" : iconBg || "var(--line-soft)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</div>
        </div>
        <div className="card-valor" style={{ fontFamily: "var(--font-display)", fontSize: 27, fontWeight: 700, color: highlight ? "#fff" : valueColor || "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", letterSpacing: "-0.5px" }}>
          {value}
        </div>
        {subValue && (
          <div style={{ fontSize: 12.5, fontWeight: 500, color: highlight ? "rgba(255,255,255,0.88)" : "var(--muted)", marginTop: 4 }}>
            {subValue}
          </div>
        )}
      </div>
      {comparison && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600, color: comparison.color }}>
          {comparison.icon}
          <span>{comparison.text}</span>
        </div>
      )}
    </div>
  );
}

export function Panel({ title, subtitle, action, children, style }) {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--line-soft)", borderRadius: 20, padding: "22px 22px 20px", boxShadow: "var(--shadow-sm)", minWidth: 0, ...style }}>
      {(title || action) && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
          <div>
            {title && <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{title}</div>}
            {subtitle && <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 2 }}>{subtitle}</div>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function SectionTitleWithBack({ title, subtitle, onBack, onAction, actionLabel, extra }) {
  return (
    <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24, gap: 16 }}>
      <div>
        {onBack && (
          <button
            className="hide-mobile"
            onClick={onBack}
            style={{ background: "none", border: "none", padding: 0, color: "var(--muted)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, marginBottom: 8 }}
          >
            <ArrowLeft size={14} /> Dashboard
          </button>
        )}
        <h2 style={{ fontSize: 30, color: "var(--ink)", margin: 0 }}>{title}</h2>
        {subtitle && <div style={{ color: "var(--muted)", fontSize: 14, marginTop: 4 }}>{subtitle}</div>}
      </div>

      <div className="page-header-actions" style={{ display: "flex", gap: 10, alignItems: "center" }}>
        {extra}
        {onAction && (
          <button
            onClick={onAction}
            style={{
              background: "var(--brand)",
              color: "#ffffff",
              border: "none",
              borderRadius: 12,
              padding: "11px 18px",
              fontSize: 13.5,
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
              boxShadow: "0 8px 18px -8px rgba(201,92,112,0.7)",
            }}
          >
            <Plus size={16} /> {actionLabel || "Novo"}
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ text }) {
  return (
    <div style={{ textAlign: "center", color: "var(--muted)", fontSize: 14, padding: "44px 16px", border: "1.5px dashed var(--line)", borderRadius: 18, background: "var(--bg)" }}>
      <div style={{ fontSize: 26, marginBottom: 6 }}>🧁</div>
      {text}
    </div>
  );
}

// Filtro de mês reutilizável (‹ Novembro de 2026 ›)
export function MonthPicker({ value, onChange }) {
  const btn = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, width: 34, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--ink-2)" };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <button className="btn-icone" style={btn} onClick={() => onChange(addMonthsKey(value, -1))} aria-label="Mês anterior"><ChevronLeft size={16} /></button>
      <div style={{ minWidth: 150, textAlign: "center", fontWeight: 700, fontSize: 14, color: "var(--ink)" }}>{formatMonthKey(value)}</div>
      <button className="btn-icone" style={btn} onClick={() => onChange(addMonthsKey(value, 1))} aria-label="Próximo mês"><ChevronRight size={16} /></button>
    </div>
  );
}

export function StatPill({ label, value, color }) {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--line-soft)", borderRadius: 14, padding: "10px 16px", minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: color || "var(--ink)", marginTop: 2 }}>{value}</div>
    </div>
  );
}

export function ListRow({ title, subtitle, value, valueColor, onEdit, onDelete, icon }) {
  return (
    <div className="card-interactive" style={{ background: "var(--surface)", border: "1px solid var(--line-soft)", borderRadius: 16, padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        {icon && (
          <div style={{ width: 38, height: 38, borderRadius: 12, background: "var(--brand-soft)", color: "var(--brand)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</div>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", lineHeight: 1.3, overflowWrap: "anywhere" }}>{title}</div>
          <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 3 }}>{subtitle}</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: valueColor || "var(--ink)" }}>{value}</span>
        <Acoes
          titulo={title}
          acoes={[
            onEdit && { label: "Editar", icon: Pencil, color: "var(--brand)", onClick: onEdit },
            onDelete && { label: "Excluir", icon: Trash2, color: "var(--danger)", onClick: onDelete },
          ]}
        />
      </div>
    </div>
  );
}

export function PixBadge({ paid, auto }) {
  if (paid && auto) {
    return (
      <span title="Pago pelo Pix automático: o dinheiro caiu na conta do Mercado Pago" style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, letterSpacing: "0.4px", padding: "2px 6px", borderRadius: 6, background: "#e8f0fe", color: "#2a56c6", verticalAlign: "middle" }}>
        PIX MERCADO PAGO
      </span>
    );
  }
  return (
    <span title={paid ? "Cliente pagou via Pix pelo QR" : "Cliente escolheu pagar agora via Pix: confira no banco e marque como pago"} style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, letterSpacing: "0.4px", padding: "2px 6px", borderRadius: 6, background: paid ? "var(--ok-soft, #e3f4ea)" : "var(--gold-soft)", color: paid ? "var(--ok)" : "var(--gold)", verticalAlign: "middle" }}>
      {paid ? "PIX" : "PIX? CONFERIR"}
    </span>
  );
}

export function QrBadge() {
  return (
    <span title="Registrado pela própria pessoa no QR Code" style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, letterSpacing: "0.4px", padding: "2px 6px", borderRadius: 6, background: "var(--cocoa-soft)", color: "var(--cocoa)", verticalAlign: "middle" }}>
      QR
    </span>
  );
}

export function ToggleButton({ active, onClick, children }) {
  return (
    <button onClick={onClick} style={{ flex: 1, padding: "10px 0", borderRadius: 12, border: active ? "1.5px solid var(--brand)" : "1px solid var(--line)", background: active ? "var(--brand-soft)" : "var(--surface)", color: active ? "var(--brand)" : "var(--muted)", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
      {children}
    </button>
  );
}

export function FieldLabel({ children }) {
  return <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-2)", marginBottom: 6 }}>{children}</div>;
}
