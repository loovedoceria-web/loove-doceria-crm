import { useState, useEffect } from "react";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { inputStyle, primaryBtnStyle } from "./estilos";


export function AuthScreen({ addToast }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [lockoutTime, setLockoutTime] = useState(0);

  useEffect(() => {
    const key = `login_attempts_${email.toLowerCase().trim()}`;
    const attemptsData = JSON.parse(localStorage.getItem(key) || "{}");
    if (attemptsData.lockedUntil && attemptsData.lockedUntil > Date.now()) {
      const remaining = Math.ceil((attemptsData.lockedUntil - Date.now()) / 1000);
      setLockoutTime(remaining);
    }
  }, [email]);

  useEffect(() => {
    if (lockoutTime <= 0) return;
    const timer = setInterval(() => {
      setLockoutTime((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutTime]);

  function recordFailedAttempt(userEmail) {
    if (!userEmail) return;
    const key = `login_attempts_${userEmail.toLowerCase().trim()}`;
    const attemptsData = JSON.parse(localStorage.getItem(key) || '{"count": 0}');
    const newCount = (attemptsData.count || 0) + 1;

    if (newCount >= 5) {
      const lockUntil = Date.now() + 5 * 60 * 1000;
      localStorage.setItem(key, JSON.stringify({ count: newCount, lockedUntil: lockUntil }));
      setLockoutTime(300);
    } else {
      localStorage.setItem(key, JSON.stringify({ count: newCount }));
    }
  }

  function clearFailedAttempts(userEmail) {
    if (!userEmail) return;
    const key = `login_attempts_${userEmail.toLowerCase().trim()}`;
    localStorage.removeItem(key);
  }

  async function submitLogin(e) {
    e.preventDefault();
    setError("");
    setInfo("");

    if (lockoutTime > 0) {
      setError(`Muitas tentativas. Tente novamente em ${Math.floor(lockoutTime / 60)}m ${lockoutTime % 60}s.`);
      return;
    }

    if (!email || !password) {
      setError("Preencha e-mail e senha.");
      return;
    }

    setLoading(true);

    if (!rememberMe) {
      supabase.auth.onAuthStateChange(() => {});
    }

    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);

    if (authErr) {
      recordFailedAttempt(email);
      if (authErr.message.includes("Invalid login credentials")) {
        setError("E-mail ou senha inválidos. Tente novamente.");
      } else {
        setError(authErr.message);
      }
    } else {
      clearFailedAttempts(email);
      addToast("Login realizado com sucesso!");
    }
  }

  async function submitReset(e) {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!email) {
      setError("Informe seu e-mail cadastrado.");
      return;
    }

    setLoading(true);
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    setLoading(false);

    if (resetErr) {
      setError("Erro ao solicitar redefinição: " + resetErr.message);
    } else {
      setInfo("Enviamos um link de redefinição para o seu e-mail.");
      addToast("Link de redefinição enviado!");
    }
  }

  return (
    <div style={{ background: "#ffffff", border: "1px solid var(--line-soft)", borderRadius: 20, padding: 36, boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.05)" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24 }}>
        <img src="/logo.png" alt="Loove Doceria" style={{ width: 60, height: 60, borderRadius: 16, objectFit: "cover", marginBottom: 12 }} />
        <div style={{ fontWeight: 800, fontSize: 20, color: "var(--ink)" }}>Loove Doceria</div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>Área Restrita e Protegida</div>
      </div>

      {mode === "login" ? (
        <form onSubmit={submitLogin} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ position: "relative" }}>
            <Mail size={16} color="var(--muted-2)" style={{ position: "absolute", left: 14, top: 14 }} />
            <input
              style={{ ...inputStyle, paddingLeft: 40, width: "100%", boxSizing: "border-box" }}
              type="email"
              placeholder="E-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading || lockoutTime > 0}
            />
          </div>

          <div style={{ position: "relative" }}>
            <Lock size={16} color="var(--muted-2)" style={{ position: "absolute", left: 14, top: 14 }} />
            <input
              style={{ ...inputStyle, paddingLeft: 40, paddingRight: 40, width: "100%", boxSizing: "border-box" }}
              type={showPassword ? "text" : "password"}
              placeholder="Senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading || lockoutTime > 0}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{ position: "absolute", right: 12, top: 12, background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: 2 }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--ink-2)", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{ accentColor: "var(--brand)" }}
              />
              Manter conectado
            </label>

            <button
              type="button"
              onClick={() => { setError(""); setInfo(""); setMode("reset"); }}
              style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 600, cursor: "pointer", fontSize: 12 }}
            >
              Esqueci minha senha
            </button>
          </div>

          {error && <div style={{ color: "var(--danger)", fontSize: 12.5, textAlign: "center", background: "var(--danger-soft)", padding: "8px 12px", borderRadius: 8 }}>{error}</div>}
          {lockoutTime > 0 && (
            <div style={{ color: "var(--danger)", fontSize: 12, textAlign: "center" }}>
              Muitas tentativas. Tente novamente em {Math.floor(lockoutTime / 60)}m {lockoutTime % 60}s.
            </div>
          )}

          <button
            style={{ ...primaryBtnStyle, marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
            type="submit"
            disabled={loading || lockoutTime > 0}
          >
            {loading ? <Loader2 size={18} className="spin" /> : null}
            {loading ? "Entrando..." : "Entrar com Segurança"}
          </button>
        </form>
      ) : (
        <form onSubmit={submitReset} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 13, color: "var(--muted)", textAlign: "center", marginBottom: 4 }}>
            Digite seu e-mail cadastrado para receber o link de redefinição.
          </div>

          <div style={{ position: "relative" }}>
            <Mail size={16} color="var(--muted-2)" style={{ position: "absolute", left: 14, top: 14 }} />
            <input
              style={{ ...inputStyle, paddingLeft: 40, width: "100%", boxSizing: "border-box" }}
              type="email"
              placeholder="Seu e-mail cadastrado"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>

          {error && <div style={{ color: "var(--danger)", fontSize: 12.5, textAlign: "center", background: "var(--danger-soft)", padding: "8px 12px", borderRadius: 8 }}>{error}</div>}
          {info && <div style={{ color: "var(--ok)", fontSize: 12.5, textAlign: "center", background: "var(--ok-soft)", padding: "8px 12px", borderRadius: 8 }}>{info}</div>}

          <button
            style={{ ...primaryBtnStyle, marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
            type="submit"
            disabled={loading}
          >
            {loading ? <Loader2 size={18} className="spin" /> : null}
            {loading ? "Enviando..." : "Enviar Link de Redefinição"}
          </button>

          <button
            type="button"
            onClick={() => { setError(""); setInfo(""); setMode("login"); }}
            style={{ background: "none", border: "none", color: "var(--muted)", fontSize: 12, fontWeight: 600, cursor: "pointer", textAlign: "center" }}
          >
            Voltar para o Login
          </button>
        </form>
      )}
    </div>
  );
}
