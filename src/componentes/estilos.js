export function iconBtnStyle(color) {
  return { border: "none", background: "transparent", cursor: "pointer", padding: 10, color, display: "flex", borderRadius: 8 };
}

export const inputStyle = {
  border: "1px solid var(--line)",
  borderRadius: 12,
  padding: "11px 14px",
  fontSize: 14,
  outline: "none",
  color: "var(--ink)",
  background: "#ffffff",
  transition: "border-color 0.15s, box-shadow 0.15s",
};

export const primaryBtnStyle = {
  border: "none",
  borderRadius: 12,
  padding: "13px 0",
  background: "var(--brand)",
  color: "#ffffff",
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
  marginTop: 4,
  boxShadow: "0 8px 18px -8px rgba(201,92,112,0.7)",
};
