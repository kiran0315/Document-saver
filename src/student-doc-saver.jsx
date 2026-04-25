import { useState, useEffect, useRef } from "react";

/* ─── IN-MEMORY STORE (fallback + primary cache) ─────────────────── */
const DB = {
  async get(k) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; }
  },
  async set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  },
  async del(k) {
    try { localStorage.removeItem(k); } catch {}
  },
  async getRaw(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  async setRaw(k, v) {
    try { localStorage.setItem(k, v); } catch {}
  },
};

function toBase64(file) {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => res(reader.result);
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function makeBlobUrl(dataUrl, mime) {
  try {
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: mime }));
  } catch { return dataUrl; }
}
function fmtSize(b = 0) {
  if (b < 1024) return b + " B";
  if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
  return (b / 1048576).toFixed(2) + " MB";
}
function fmtDate(iso) {
  try { return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); }
  catch { return "—"; }
}

/* ─── CONSTANTS ───────────────────────────────────────────────────── */
const CATS = ["All", "Academic", "Certificates", "Personal", "Projects", "Others"];
const CAT = {
  Academic:     { color: "#2563EB", light: "#EFF6FF", icon: "📘" },
  Certificates: { color: "#D97706", light: "#FFFBEB", icon: "🏅" },
  Personal:     { color: "#7C3AED", light: "#F5F3FF", icon: "🧑" },
  Projects:     { color: "#059669", light: "#ECFDF5", icon: "🚀" },
  Others:       { color: "#DC2626", light: "#FEF2F2", icon: "📎" },
};
function fileEmoji(type = "") {
  if (type.startsWith("application/pdf")) return "📄";
  if (type.startsWith("image/")) return "🖼️";
  if (type.includes("word")) return "📝";
  if (type.includes("excel") || type.includes("spreadsheet")) return "📊";
  if (type.includes("powerpoint") || type.includes("presentation")) return "📋";
  if (type.startsWith("text/")) return "📃";
  return "📎";
}

/* ─── STYLES ──────────────────────────────────────────────────────── */
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Sora:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Inter', sans-serif; background: #F1F5F9; color: #1E293B; }
  button, input { font-family: 'Inter', sans-serif; }
  input::placeholder { color: #94A3B8; }
  .sora { font-family: 'Sora', sans-serif; }
  ::-webkit-scrollbar { width: 5px; }
  ::-webkit-scrollbar-thumb { background: #CBD5E1; border-radius: 4px; }
  @keyframes popIn { from { opacity:0; transform: scale(.96) translateY(8px); } to { opacity:1; transform: scale(1) translateY(0); } }
  @keyframes toastIn { from { opacity:0; transform: translateX(-50%) translateY(12px); } to { opacity:1; transform: translateX(-50%) translateY(0); } }
  .pop { animation: popIn .25s ease both; }
  .toast-anim { animation: toastIn .25s ease both; }
  @media (max-width: 700px) { .dsk { display: none !important; } }
`;

/* ══════════════════════════════════════════════════════
   REUSABLE UI BITS
══════════════════════════════════════════════════════ */
function Btn({ children, variant = "primary", full, small, disabled, onClick, style = {} }) {
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
    border: "none", borderRadius: 10, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer",
    fontSize: small ? 13 : 14, padding: small ? "8px 14px" : full ? "13px 0" : "11px 20px",
    width: full ? "100%" : undefined, transition: "all .15s", opacity: disabled ? .6 : 1,
    ...style,
  };
  const themes = {
    primary: { background: "#2563EB", color: "#fff" },
    ghost: { background: "transparent", color: "#475569", border: "1.5px solid #E2E8F0" },
    danger: { background: "#FEF2F2", color: "#DC2626", border: "1.5px solid #FECACA" },
    navy: { background: "#1E3A5F", color: "#fff" },
  };
  return (
    <button onClick={disabled ? undefined : onClick} style={{ ...base, ...themes[variant] }}>
      {children}
    </button>
  );
}

function Input({ label, type = "text", placeholder, value, onChange, hint }) {
  const [focus, setFocus] = useState(false);
  return (
    <div style={{ marginBottom: 16 }}>
      {label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>{label}</label>}
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={{
          width: "100%", padding: "11px 14px", fontSize: 14, borderRadius: 10, outline: "none",
          border: `1.5px solid ${focus ? "#2563EB" : "#E2E8F0"}`,
          background: focus ? "#fff" : "#F8FAFC", color: "#1E293B",
          boxShadow: focus ? "0 0 0 3px rgba(37,99,235,.1)" : "none",
          transition: "all .15s",
        }}
      />
      {hint && <div style={{ fontSize: 12, color: "#94A3B8", marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

function Toast({ msg, type }) {
  return (
    <div className="toast-anim" style={{
      position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
      background: type === "error" ? "#DC2626" : "#1E293B",
      color: "#fff", borderRadius: 12, padding: "12px 22px",
      fontWeight: 600, fontSize: 14, zIndex: 999,
      boxShadow: "0 8px 32px rgba(0,0,0,.18)", whiteSpace: "nowrap",
    }}>
      {type === "error" ? "⚠️ " : "✅ "}{msg}
    </div>
  );
}

function Modal({ children, onClose }) {
  return (
    <div onClick={e => e.target === e.currentTarget && onClose()} style={{
      position: "fixed", inset: 0, background: "rgba(15,23,42,.5)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 200, padding: 20, backdropFilter: "blur(2px)",
    }}>
      <div className="pop" style={{ background: "#fff", borderRadius: 20, padding: 32, width: "100%", maxWidth: 460, boxShadow: "0 24px 64px rgba(0,0,0,.16)" }}>
        {children}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   SETTINGS MODAL (shared by student + admin)
══════════════════════════════════════════════════════ */
function SettingsModal({ user, onClose, changePassword, onMsg }) {
  const [tab, setTab] = useState("profile"); // profile | password
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleChangePass(e) {
    e.preventDefault();
    setErr("");
    if (newPass.length < 6) { setErr("New password must be at least 6 characters."); return; }
    if (newPass !== confirmPass) { setErr("Passwords do not match."); return; }
    setBusy(true);
    const error = await changePassword(oldPass, newPass);
    setBusy(false);
    if (error) { setErr(error); return; }
    onMsg("Password changed successfully!");
    onClose();
  }

  return (
    <div onClick={e => e.target === e.currentTarget && onClose()} style={{
      position: "fixed", inset: 0, background: "rgba(15,23,42,.5)", display: "flex",
      alignItems: "center", justifyContent: "center", zIndex: 300, padding: 20, backdropFilter: "blur(2px)",
    }}>
      <div className="pop" style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 440, boxShadow: "0 24px 64px rgba(0,0,0,.16)", overflow: "hidden" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderBottom: "1px solid #F1F5F9" }}>
          <h3 className="sora" style={{ fontSize: 18, fontWeight: 800 }}>⚙️ Settings</h3>
          <button onClick={onClose} style={{ width: 30, height: 30, borderRadius: 8, border: "none", background: "#F1F5F9", cursor: "pointer", fontSize: 15 }}>✕</button>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", borderBottom: "1px solid #F1F5F9" }}>
          {[["profile", "👤 Profile"], ["password", "🔒 Change Password"]].map(([t, label]) => (
            <button key={t} onClick={() => { setTab(t); setErr(""); }} style={{
              flex: 1, padding: "12px 0", border: "none", background: "transparent", cursor: "pointer",
              fontWeight: 700, fontSize: 13,
              color: tab === t ? "#2563EB" : "#94A3B8",
              borderBottom: tab === t ? "2px solid #2563EB" : "2px solid transparent",
              marginBottom: -1, transition: "color .15s",
            }}>{label}</button>
          ))}
        </div>

        <div style={{ padding: "24px 24px 28px" }}>
          {/* Profile tab */}
          {tab === "profile" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
                <div style={{ width: 60, height: 60, background: "linear-gradient(135deg,#2563EB,#7C3AED)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 24, fontWeight: 800 }}>
                  {user.name[0].toUpperCase()}
                </div>
                <div>
                  <div className="sora" style={{ fontWeight: 800, fontSize: 17 }}>{user.name}</div>
                  <div style={{ fontSize: 13, color: "#64748B", marginTop: 2 }}>{user.email}</div>
                  <span style={{ display: "inline-block", marginTop: 6, background: user.role === "admin" ? "#FEF3C7" : "#EFF6FF", color: user.role === "admin" ? "#D97706" : "#2563EB", borderRadius: 6, padding: "2px 10px", fontSize: 12, fontWeight: 700, textTransform: "capitalize" }}>
                    {user.role === "admin" ? "🛡️ Admin" : "👨‍🎓 Student"}
                  </span>
                </div>
              </div>
              <div style={{ background: "#F8FAFC", borderRadius: 12, padding: "14px 16px", border: "1px solid #E2E8F0" }}>
                {[["Full Name", user.name], ["Email", user.email], ["Role", user.role === "admin" ? "Administrator" : "Student"], ["Joined", user.joined ? new Date(user.joined).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }) : "—"]].map(([label, val]) => (
                  <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #F1F5F9" }}>
                    <span style={{ fontSize: 13, color: "#64748B", fontWeight: 600 }}>{label}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "#1E293B" }}>{val}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Password tab */}
          {tab === "password" && (
            <form onSubmit={handleChangePass}>
              <Input label="Current Password" type="password" placeholder="••••••••" value={oldPass} onChange={setOldPass} />
              <Input label="New Password" type="password" placeholder="Min. 6 characters" value={newPass} onChange={setNewPass} />
              <Input label="Confirm New Password" type="password" placeholder="••••••••" value={confirmPass} onChange={setConfirmPass} />
              {err && (
                <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#DC2626", borderRadius: 8, padding: "10px 14px", fontSize: 13, marginBottom: 14 }}>
                  ⚠️ {err}
                </div>
              )}
              <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                <Btn variant="ghost" onClick={onClose} style={{ flex: 1 }}>Cancel</Btn>
                <Btn full={false} disabled={busy} onClick={handleChangePass} style={{ flex: 2, padding: "11px 0" }}>
                  {busy ? "Saving…" : "Update Password"}
                </Btn>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   LOGIN PAGE
══════════════════════════════════════════════════════ */
function LoginPage({ onLogin }) {
  const [role, setRole] = useState("student");
  const [mode, setMode] = useState("signin"); // signin | signup | forgot
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotNew, setForgotNew] = useState("");
  const [forgotConfirm, setForgotConfirm] = useState("");
  const [forgotStep, setForgotStep] = useState(1); // 1=enter email, 2=set new pass
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (role === "admin") {
        const users = (await DB.get("users")) || [];
        // Check if admin changed password stored in DB
        const dbAdmin = users.find(u => u.id === "admin_root");
        if (dbAdmin && dbAdmin.pass) {
          if (email === dbAdmin.email && pass === dbAdmin.pass) { onLogin(dbAdmin); return; }
        }
        if (email === "kiransai35815@gmail.com" && pass === "kiran@0315") {
          onLogin({ id: "admin_root", name: "Kiran Sai", email, role: "admin", joined: new Date().toISOString() });
          return;
        }
        setErr("Invalid admin credentials."); return;
      }
      const users = (await DB.get("users")) || [];
      if (mode === "signin") {
        const found = users.find(u => u.role === "student" && u.email === email && u.pass === pass);
        if (found) { onLogin(found); return; }
        setErr("Email or password is incorrect."); return;
      }
      if (!name.trim()) { setErr("Please enter your full name."); return; }
      if (pass.length < 6) { setErr("Password must be at least 6 characters."); return; }
      if (pass !== confirm) { setErr("Passwords don't match."); return; }
      if (users.find(u => u.email === email)) { setErr("An account with this email already exists."); return; }
      const user = { id: "u_" + uid(), name: name.trim(), email, pass, role: "student", joined: new Date().toISOString() };
      await DB.set("users", [...users, user]);
      onLogin(user);
    } catch { setErr("Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  async function handleForgot(e) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (forgotStep === 1) {
        const users = (await DB.get("users")) || [];
        const found = users.find(u => u.email === forgotEmail && u.role === "student");
        if (!found) { setErr("No account found with this email."); return; }
        setForgotStep(2);
      } else {
        if (forgotNew.length < 6) { setErr("Password must be at least 6 characters."); return; }
        if (forgotNew !== forgotConfirm) { setErr("Passwords don't match."); return; }
        const users = (await DB.get("users")) || [];
        const idx = users.findIndex(u => u.email === forgotEmail && u.role === "student");
        users[idx].pass = forgotNew;
        await DB.set("users", users);
        setMode("signin"); setForgotStep(1); setForgotEmail(""); setForgotNew(""); setForgotConfirm("");
        setErr(""); alert("Password reset! You can now sign in.");
      }
    } catch { setErr("Something went wrong."); }
    finally { setBusy(false); }
  }

  function handleGoogleSignIn() {
    // Simulate Google sign-in: create/login a demo Google account
    const googleUser = {
      id: "google_" + uid(),
      name: "Google User",
      email: "googleuser@gmail.com",
      pass: "__google__",
      role: "student",
      joined: new Date().toISOString(),
      provider: "google",
    };
    DB.get("users").then(users => {
      const all = users || [];
      const existing = all.find(u => u.email === googleUser.email && u.provider === "google");
      if (existing) { onLogin(existing); return; }
      DB.set("users", [...all, googleUser]).then(() => onLogin(googleUser));
    });
  }

  const leftFeatures = ["📁 Store PDFs, images, Word, Excel & more", "🔒 Files saved securely to your account", "⬇️ One-click download to your device"];

  return (
    <div style={{ minHeight: "100vh", display: "flex", background: "#F1F5F9" }}>
      {/* Left branding panel */}
      <div className="dsk" style={{ width: 440, flexShrink: 0, background: "#2563EB", padding: "56px 52px", display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", width: 380, height: 380, borderRadius: "50%", background: "rgba(255,255,255,.06)", top: -120, right: -100 }} />
        <div style={{ position: "absolute", width: 260, height: 260, borderRadius: "50%", background: "rgba(255,255,255,.05)", bottom: 20, left: -80 }} />
        <div style={{ position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 60 }}>
            <div style={{ width: 42, height: 42, background: "rgba(255,255,255,.2)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>🎓</div>
            <span className="sora" style={{ fontSize: 22, fontWeight: 800, color: "#fff" }}>DocVault</span>
          </div>
          <h1 className="sora" style={{ fontSize: 34, fontWeight: 800, color: "#fff", lineHeight: 1.25, marginBottom: 16 }}>
            All your academic<br />documents in one<br />secure place.
          </h1>
          <p style={{ color: "rgba(255,255,255,.75)", lineHeight: 1.75, fontSize: 15 }}>Upload, categorise and download any file — anytime, from any device.</p>
        </div>
        <div style={{ position: "relative" }}>
          {leftFeatures.map(t => (
            <div key={t} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <span style={{ color: "rgba(255,255,255,.85)", fontSize: 14 }}>{t}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right form panel */}
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
        <div className="pop" style={{ width: "100%", maxWidth: 420, background: "#fff", borderRadius: 20, padding: "40px 36px", boxShadow: "0 4px 32px rgba(0,0,0,.08)" }}>

          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 28 }}>
            <div style={{ width: 38, height: 38, background: "#EFF6FF", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>🎓</div>
            <span className="sora" style={{ fontSize: 18, fontWeight: 800 }}>DocVault</span>
          </div>

          {/* ── FORGOT PASSWORD FLOW ── */}
          {mode === "forgot" && (
            <div>
              <button onClick={() => { setMode("signin"); setForgotStep(1); setErr(""); }} style={{ background: "none", border: "none", color: "#2563EB", fontWeight: 700, fontSize: 13, cursor: "pointer", marginBottom: 16, padding: 0 }}>← Back to Sign In</button>
              <h2 className="sora" style={{ fontSize: 21, fontWeight: 800, marginBottom: 4 }}>Reset Password</h2>
              <p style={{ color: "#64748B", fontSize: 13, marginBottom: 24 }}>
                {forgotStep === 1 ? "Enter your registered email to continue." : "Set your new password below."}
              </p>
              <form onSubmit={handleForgot}>
                {forgotStep === 1 ? (
                  <Input label="Registered Email" type="email" placeholder="you@email.com" value={forgotEmail} onChange={setForgotEmail} />
                ) : (
                  <>
                    <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "10px 14px", fontSize: 13, color: "#166534", marginBottom: 16 }}>
                      ✅ Account found for <strong>{forgotEmail}</strong>
                    </div>
                    <Input label="New Password" type="password" placeholder="Min. 6 characters" value={forgotNew} onChange={setForgotNew} />
                    <Input label="Confirm New Password" type="password" placeholder="••••••••" value={forgotConfirm} onChange={setForgotConfirm} />
                  </>
                )}
                {err && <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#DC2626", borderRadius: 8, padding: "10px 14px", fontSize: 13, marginBottom: 14 }}>⚠️ {err}</div>}
                <Btn full disabled={busy} onClick={handleForgot} style={{ marginTop: 4 }}>
                  {busy ? "Please wait…" : forgotStep === 1 ? "Find My Account →" : "Reset Password →"}
                </Btn>
              </form>
            </div>
          )}

          {/* ── NORMAL LOGIN / SIGNUP FLOW ── */}
          {mode !== "forgot" && (
            <>
              {/* Role toggle */}
              <div style={{ display: "flex", background: "#F1F5F9", borderRadius: 10, padding: 4, marginBottom: 24 }}>
                {[["student", "👨‍🎓 Student"], ["admin", "🛡️ Admin"]].map(([r, label]) => (
                  <button key={r} onClick={() => { setRole(r); setErr(""); }} style={{
                    flex: 1, padding: "9px 0", borderRadius: 8, border: "none", cursor: "pointer",
                    fontWeight: 700, fontSize: 13,
                    background: role === r ? "#fff" : "transparent",
                    color: role === r ? "#2563EB" : "#64748B",
                    boxShadow: role === r ? "0 1px 4px rgba(0,0,0,.1)" : "none",
                    transition: "all .15s",
                  }}>{label}</button>
                ))}
              </div>

              {/* Sign in / Sign up tabs */}
              {role === "student" && (
                <div style={{ display: "flex", borderBottom: "2px solid #F1F5F9", marginBottom: 24 }}>
                  {[["signin", "Sign In"], ["signup", "Create Account"]].map(([m, label]) => (
                    <button key={m} onClick={() => { setMode(m); setErr(""); }} style={{
                      flex: 1, padding: "10px 0", border: "none", background: "transparent",
                      cursor: "pointer", fontWeight: 700, fontSize: 14,
                      color: mode === m ? "#2563EB" : "#94A3B8",
                      borderBottom: mode === m ? "2px solid #2563EB" : "2px solid transparent",
                      marginBottom: -2, transition: "color .15s",
                    }}>{label}</button>
                  ))}
                </div>
              )}

              <h2 className="sora" style={{ fontSize: 21, fontWeight: 800, marginBottom: 4 }}>
                {role === "admin" ? "Admin Login" : mode === "signin" ? "Welcome back!" : "Get started free"}
              </h2>
              <p style={{ color: "#64748B", fontSize: 13, marginBottom: 22 }}>
                {role === "admin" ? "Access the admin control panel" : mode === "signin" ? "Sign in to view your documents" : "Create your free student account"}
              </p>

              {/* Google Sign-In — students only */}
              {role === "student" && (
                <>
                  <button onClick={handleGoogleSignIn} style={{
                    width: "100%", padding: "11px 0", borderRadius: 10, border: "1.5px solid #E2E8F0",
                    background: "#fff", cursor: "pointer", display: "flex", alignItems: "center",
                    justifyContent: "center", gap: 10, fontWeight: 700, fontSize: 14, color: "#374151",
                    marginBottom: 16, transition: "all .15s",
                  }}
                    onMouseEnter={e => { e.currentTarget.style.background = "#F8FAFC"; e.currentTarget.style.borderColor = "#CBD5E1"; }}
                    onMouseLeave={e => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.borderColor = "#E2E8F0"; }}>
                    <svg width="18" height="18" viewBox="0 0 48 48">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                    </svg>
                    Continue with Google
                  </button>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                    <div style={{ flex: 1, height: 1, background: "#E2E8F0" }} />
                    <span style={{ fontSize: 12, color: "#94A3B8", fontWeight: 600 }}>or</span>
                    <div style={{ flex: 1, height: 1, background: "#E2E8F0" }} />
                  </div>
                </>
              )}

              <form onSubmit={submit} autoComplete="off">
                {mode === "signup" && role === "student" && (
                  <Input label="Full Name" placeholder="e.g. Arjun Sharma" value={name} onChange={setName} />
                )}
                <Input label="Email Address" type="email" placeholder="Enter your email" value={email} onChange={setEmail} />
                <Input label="Password" type="password" placeholder="••••••••" value={pass} onChange={setPass} />
                {mode === "signup" && role === "student" && (
                  <Input label="Confirm Password" type="password" placeholder="••••••••" value={confirm} onChange={setConfirm} />
                )}

                {err && <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#DC2626", borderRadius: 8, padding: "10px 14px", fontSize: 13, marginBottom: 14 }}>⚠️ {err}</div>}

                {/* Forgot password link */}
                {mode === "signin" && role === "student" && (
                  <div style={{ textAlign: "right", marginBottom: 14, marginTop: -4 }}>
                    <button type="button" onClick={() => { setMode("forgot"); setErr(""); }} style={{ background: "none", border: "none", color: "#2563EB", fontWeight: 600, fontSize: 13, cursor: "pointer", padding: 0 }}>
                      Forgot password?
                    </button>
                  </div>
                )}

                <Btn full disabled={busy} onClick={submit}>
                  {busy ? "Please wait…" : role === "admin" ? "Access Admin Panel" : mode === "signin" ? "Sign In →" : "Create Account →"}
                </Btn>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   STUDENT DASHBOARD
══════════════════════════════════════════════════════ */
function StudentApp({ user, onLogout }) {
  const [docs, setDocs] = useState([]);
  const [catFilter, setCatFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState([]);
  const [upCat, setUpCat] = useState("Academic");
  const [drag, setDrag] = useState(false);
  const [toast, setToast] = useState(null);
  const [delDoc, setDelDoc] = useState(null);
  const [dlId, setDlId] = useState(null);
  const [viewDoc, setViewDoc] = useState(null);
  const [viewSrc, setViewSrc] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const fileRef = useRef();

 // eslint-disable-next-line react-hooks/exhaustive-deps
useEffect(() => { load(); }, []);

  async function load() {
    const d = (await DB.get("docs_" + user.id)) || [];
    setDocs(d);
  }
  async function save(d) { await DB.set("docs_" + user.id, d); setDocs(d); }

  function msg(text, type = "ok") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  }

  function pickFiles(files) { setPending(Array.from(files)); setShowUpload(true); }

  async function upload() {
    if (!pending.length) return;
    setBusy(true);
    const next = [...docs];
    for (const f of pending) {
      try {
        const data = await toBase64(f);
        const id = "doc_" + uid();
        await DB.setRaw(id, data);
        next.push({ id, name: f.name, size: f.size, type: f.type, cat: upCat, at: new Date().toISOString() });
      } catch { msg("Failed to save: " + f.name, "err"); }
    }
    await save(next);
    setBusy(false); setShowUpload(false); setPending([]);
    msg(pending.length + " file(s) uploaded!");
  }

  async function download(doc) {
    setDlId(doc.id);
    const raw = await DB.getRaw(doc.id);
    if (!raw) { msg("File data not found.", "err"); setDlId(null); return; }
    const a = document.createElement("a");
    a.href = raw; a.download = doc.name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    msg("Downloading: " + doc.name);
    setDlId(null);
  }

  async function remove(doc) {
    await DB.del(doc.id);
    await save(docs.filter(d => d.id !== doc.id));
    setDelDoc(null); msg(doc.name + " deleted.");
  }

  async function openView(doc) {
    setViewDoc(doc); setViewSrc(null);
    const raw = await DB.getRaw(doc.id);
    setViewSrc(raw || "");
  }

  async function changePassword(oldPass, newPass) {
    const users = (await DB.get("users")) || [];
    const idx = users.findIndex(u => u.id === user.id);
    if (idx === -1 || users[idx].pass !== oldPass) return "Current password is incorrect.";
    users[idx].pass = newPass;
    await DB.set("users", users);
    return null;
  }

  const shown = docs.filter(d =>
    (catFilter === "All" || d.cat === catFilter) &&
    d.name.toLowerCase().includes(search.toLowerCase())
  );
  const counts = CATS.reduce((a, c) => ({ ...a, [c]: c === "All" ? docs.length : docs.filter(d => d.cat === c).length }), {});
  const totalSz = docs.reduce((a, d) => a + (d.size || 0), 0);

  return (
    <div style={{ minHeight: "100vh", background: "#F1F5F9" }}>
      {/* Nav */}
      <nav style={{ background: "#fff", borderBottom: "1px solid #E2E8F0", height: 62, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 24px", position: "sticky", top: 0, zIndex: 50, boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 34, height: 34, background: "#EFF6FF", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17 }}>🎓</div>
          <span className="sora" style={{ fontSize: 17, fontWeight: 800 }}>DocVault</span>
        </div>
        <div className="dsk" style={{ position: "relative", width: 280 }}>
          <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "#94A3B8" }}>🔍</span>
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search documents…"
            style={{ width: "100%", paddingLeft: 36, paddingRight: 14, paddingTop: 9, paddingBottom: 9, borderRadius: 10, border: "1.5px solid #E2E8F0", background: "#F8FAFC", fontSize: 13, outline: "none", color: "#1E293B" }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Btn onClick={() => { setPending([]); setShowUpload(true); }}>
            <span style={{ fontSize: 16 }}>+</span><span className="dsk">Upload</span>
          </Btn>
          <button onClick={() => setShowSettings(true)} title="Settings" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid #E2E8F0", background: "#F8FAFC", cursor: "pointer", fontSize: 18, display: "flex", alignItems: "center", justifyContent: "center" }}>⚙️</button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", borderRadius: 10, border: "1px solid #E2E8F0", background: "#F8FAFC" }}>
            <div style={{ width: 26, height: 26, background: "#2563EB", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 12, fontWeight: 700 }}>
              {user.name[0].toUpperCase()}
            </div>
            <span className="dsk" style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>{user.name.split(" ")[0]}</span>
            <span onClick={onLogout} title="Logout" style={{ fontSize: 12, color: "#94A3B8", cursor: "pointer", paddingLeft: 4 }}>↩</span>
          </div>
        </div>
      </nav>

      <div style={{ display: "flex", maxWidth: 1260, margin: "0 auto", padding: "22px 18px", gap: 20 }}>
        {/* Sidebar */}
        <aside className="dsk" style={{ width: 210, flexShrink: 0 }}>
          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", overflow: "hidden" }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid #F1F5F9" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#94A3B8", textTransform: "uppercase", letterSpacing: ".8px", marginBottom: 8 }}>Storage</div>
              <div style={{ height: 5, background: "#F1F5F9", borderRadius: 3 }}>
                <div style={{ height: "100%", width: Math.min((totalSz / (10 * 1024 * 1024)) * 100, 100) + "%", background: "#2563EB", borderRadius: 3, transition: "width .4s" }} />
              </div>
              <div style={{ fontSize: 12, color: "#64748B", marginTop: 5 }}>{fmtSize(totalSz)} used</div>
            </div>
            {CATS.map(cat => {
              const m = CAT[cat];
              const active = catFilter === cat;
              return (
                <button key={cat} onClick={() => setCatFilter(cat)} style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "10px 16px", border: "none", cursor: "pointer", textAlign: "left",
                  background: active ? "#EFF6FF" : "transparent",
                  color: active ? "#2563EB" : "#475569",
                  fontWeight: active ? 700 : 500, fontSize: 14,
                  borderLeft: active ? "3px solid #2563EB" : "3px solid transparent",
                  transition: "background .15s",
                }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {cat === "All" ? "📂" : m.icon} {cat}
                  </span>
                  <span style={{ background: active ? "#DBEAFE" : "#F1F5F9", color: active ? "#2563EB" : "#64748B", borderRadius: 20, padding: "1px 8px", fontSize: 12, fontWeight: 700 }}>
                    {counts[cat]}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main */}
        <main style={{ flex: 1, minWidth: 0 }}>
          {/* Mobile search */}
          <div style={{ position: "relative", marginBottom: 16 }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "#94A3B8" }}>🔍</span>
            <input
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search documents…"
              style={{ width: "100%", paddingLeft: 36, paddingRight: 14, paddingTop: 10, paddingBottom: 10, borderRadius: 10, border: "1.5px solid #E2E8F0", background: "#fff", fontSize: 14, outline: "none", color: "#1E293B" }}
            />
          </div>

          {/* Stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 18 }}>
            {[
              { label: "Total Files", val: docs.length, icon: "📄", c: "#2563EB", bg: "#EFF6FF" },
              { label: "Storage", val: fmtSize(totalSz), icon: "💾", c: "#059669", bg: "#ECFDF5" },
              { label: "Categories", val: Object.keys(CAT).filter(k => docs.some(d => d.cat === k)).length, icon: "🗂️", c: "#D97706", bg: "#FFFBEB" },
            ].map(s => (
              <div key={s.label} style={{ background: "#fff", borderRadius: 13, border: "1px solid #E2E8F0", padding: "14px 16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#94A3B8", textTransform: "uppercase", letterSpacing: ".5px" }}>{s.label}</span>
                  <div style={{ width: 28, height: 28, background: s.bg, borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>{s.icon}</div>
                </div>
                <div className="sora" style={{ fontSize: 22, fontWeight: 800, color: s.c }}>{s.val}</div>
              </div>
            ))}
          </div>

          {/* Category pills (visible always, good for mobile) */}
          <div style={{ display: "flex", gap: 8, overflowX: "auto", marginBottom: 18, paddingBottom: 2 }}>
            {CATS.map(cat => {
              const active = catFilter === cat;
              const m = CAT[cat];
              return (
                <button key={cat} onClick={() => setCatFilter(cat)} style={{
                  whiteSpace: "nowrap", borderRadius: 20, border: active ? "none" : "1px solid #E2E8F0",
                  padding: "7px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer",
                  background: active ? "#2563EB" : "#fff", color: active ? "#fff" : "#475569",
                  boxShadow: active ? "0 3px 10px rgba(37,99,235,.22)" : "none",
                  transition: "all .15s",
                }}>
                  {cat === "All" ? "📂" : m.icon} {cat} ({counts[cat]})
                </button>
              );
            })}
          </div>

          {/* Section heading */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <h2 className="sora" style={{ fontSize: 16, fontWeight: 800 }}>
              {catFilter === "All" ? "All Documents" : catFilter}
              <span style={{ fontSize: 13, fontWeight: 500, color: "#94A3B8", marginLeft: 8 }}>{shown.length} file{shown.length !== 1 ? "s" : ""}</span>
            </h2>
          </div>

          {/* Empty */}
          {shown.length === 0 && (
            <div style={{ background: "#fff", borderRadius: 16, border: "1px dashed #CBD5E1", padding: "60px 32px", textAlign: "center" }}>
              <div style={{ fontSize: 44, marginBottom: 12 }}>📂</div>
              <div className="sora" style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>{search ? "No results found" : "No documents yet"}</div>
              <div style={{ color: "#64748B", fontSize: 14, marginBottom: 22 }}>{search ? `Nothing matches "${search}"` : "Upload your first file to get started"}</div>
              {!search && <Btn onClick={() => { setPending([]); setShowUpload(true); }}>+ Upload Document</Btn>}
            </div>
          )}

          {/* Grid */}
          {shown.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 14 }}>
              {shown.map(doc => {
                const m = CAT[doc.cat] || { color: "#64748B", light: "#F1F5F9", icon: "📎" };
                return (
                  <div key={doc.id} style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", padding: 18, transition: "box-shadow .2s, transform .2s", cursor: "default" }}
                    onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 6px 20px rgba(0,0,0,.08)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
                    onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.transform = "none"; }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <div style={{ width: 44, height: 44, background: "#F8FAFC", borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, border: "1px solid #F1F5F9" }}>
                        {fileEmoji(doc.type)}
                      </div>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, borderRadius: 6, padding: "3px 9px", fontSize: 12, fontWeight: 700, background: m.light, color: m.color }}>
                        {m.icon} {doc.cat}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#0F172A", marginBottom: 4, lineHeight: 1.4, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", wordBreak: "break-word" }}>
                      {doc.name}
                    </div>
                    <div style={{ fontSize: 12, color: "#94A3B8", marginBottom: 14 }}>
                      {fmtSize(doc.size)} · {fmtDate(doc.at)}
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => openView(doc)} style={{ flex: 1, padding: "8px 0", fontSize: 13, fontWeight: 700, background: "#F8FAFC", border: "1.5px solid #E2E8F0", borderRadius: 9, color: "#475569", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 4, transition: "all .15s" }}
                        onMouseEnter={e => { e.currentTarget.style.background = "#EFF6FF"; e.currentTarget.style.borderColor = "#BFDBFE"; e.currentTarget.style.color = "#2563EB"; }}
                        onMouseLeave={e => { e.currentTarget.style.background = "#F8FAFC"; e.currentTarget.style.borderColor = "#E2E8F0"; e.currentTarget.style.color = "#475569"; }}>
                        👁 View
                      </button>
                      <Btn onClick={() => download(doc)} disabled={dlId === doc.id} style={{ flex: 1, padding: "8px 0", fontSize: 13 }}>
                        {dlId === doc.id ? "⏳" : "⬇️"}
                      </Btn>
                      <button onClick={() => setDelDoc(doc)} style={{ width: 36, background: "#FEF2F2", border: "1.5px solid #FECACA", borderRadius: 9, color: "#DC2626", fontSize: 15, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "all .15s" }}
                        onMouseEnter={e => { e.currentTarget.style.background = "#DC2626"; e.currentTarget.style.color = "#fff"; }}
                        onMouseLeave={e => { e.currentTarget.style.background = "#FEF2F2"; e.currentTarget.style.color = "#DC2626"; }}>
                        🗑
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Upload modal */}
      {showUpload && (
        <Modal onClose={() => { if (!busy) { setShowUpload(false); setPending([]); } }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <h3 className="sora" style={{ fontSize: 19, fontWeight: 800 }}>Upload Document</h3>
            <button onClick={() => { if (!busy) { setShowUpload(false); setPending([]); } }} style={{ background: "#F1F5F9", border: "none", borderRadius: 8, width: 30, height: 30, cursor: "pointer", fontSize: 15 }}>✕</button>
          </div>

          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); pickFiles(e.dataTransfer.files); }}
            onClick={() => fileRef.current?.click()}
            style={{ border: `2px dashed ${drag ? "#2563EB" : "#CBD5E1"}`, borderRadius: 14, padding: "30px 20px", textAlign: "center", cursor: "pointer", background: drag ? "#EFF6FF" : "#F8FAFC", transition: "all .15s", marginBottom: 20 }}>
            <div style={{ fontSize: 30, marginBottom: 8 }}>📁</div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>
              {pending.length > 0 ? `${pending.length} file(s) selected` : "Drop files or click to browse"}
            </div>
            <div style={{ color: "#94A3B8", fontSize: 13 }}>
              {pending.length > 0
                ? pending.map(f => f.name).join(", ").slice(0, 55) + (pending.map(f => f.name).join(", ").length > 55 ? "…" : "")
                : "PDF, DOCX, XLSX, PNG, JPG and more"}
            </div>
            <input ref={fileRef} type="file" multiple style={{ display: "none" }} onChange={e => pickFiles(e.target.files)} />
          </div>

          {/* Category */}
          <div style={{ marginBottom: 22 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 10 }}>Category</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {CATS.filter(c => c !== "All").map(cat => {
                const m = CAT[cat];
                const active = upCat === cat;
                return (
                  <button key={cat} onClick={() => setUpCat(cat)} style={{
                    border: active ? "none" : "1.5px solid #E2E8F0", borderRadius: 8, padding: "8px 13px",
                    cursor: "pointer", background: active ? m.light : "transparent",
                    color: active ? m.color : "#475569", fontWeight: active ? 700 : 500, fontSize: 13,
                    boxShadow: active ? `0 0 0 1.5px ${m.color}` : "none", transition: "all .15s",
                  }}>{m.icon} {cat}</button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <Btn variant="ghost" onClick={() => { if (!busy) { setShowUpload(false); setPending([]); } }} style={{ flex: 1 }}>Cancel</Btn>
            <Btn onClick={upload} disabled={!pending.length || busy} style={{ flex: 2, padding: "12px 0" }}>
              {busy ? "Saving…" : `Save ${pending.length > 0 ? pending.length + " File(s)" : ""}`}
            </Btn>
          </div>
        </Modal>
      )}

      {/* Delete confirm */}
      {delDoc && (
        <Modal onClose={() => setDelDoc(null)}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🗑️</div>
            <h3 className="sora" style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Delete Document?</h3>
            <p style={{ color: "#64748B", fontSize: 14, lineHeight: 1.6, marginBottom: 24 }}>
              <strong>"{delDoc.name}"</strong> will be permanently deleted.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <Btn variant="ghost" onClick={() => setDelDoc(null)} style={{ flex: 1 }}>Cancel</Btn>
              <button onClick={() => remove(delDoc)} style={{ flex: 1, background: "#DC2626", color: "#fff", border: "none", borderRadius: 10, padding: "11px 0", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Delete</button>
            </div>
          </div>
        </Modal>
      )}

      {/* View Document Modal */}
      {viewDoc && (
        <div onClick={e => { if (e.target === e.currentTarget) { setViewDoc(null); setViewSrc(null); } }} style={{
          position: "fixed", inset: 0, background: "rgba(15,23,42,.6)", display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 200, padding: 20, backdropFilter: "blur(3px)",
        }}>
          <div className="pop" style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 780, maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 64px rgba(0,0,0,.2)", overflow: "hidden" }}>
            {/* Modal header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 24px", borderBottom: "1px solid #E2E8F0", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span style={{ fontSize: 22 }}>{fileEmoji(viewDoc.type)}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="sora" style={{ fontWeight: 800, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{viewDoc.name}</div>
                  <div style={{ fontSize: 12, color: "#94A3B8" }}>{fmtSize(viewDoc.size)} · {fmtDate(viewDoc.at)}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                <Btn small onClick={() => download(viewDoc)} disabled={dlId === viewDoc.id}>⬇️ Download</Btn>
                <button onClick={() => { setViewDoc(null); setViewSrc(null); }} style={{ width: 32, height: 32, borderRadius: 8, border: "none", background: "#F1F5F9", cursor: "pointer", fontSize: 15 }}>✕</button>
              </div>
            </div>
            {/* Preview area */}
            <div style={{ flex: 1, overflow: "auto", background: "#F8FAFC", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 340 }}>
              {!viewSrc && <div style={{ color: "#94A3B8", fontSize: 14 }}>Loading preview…</div>}
              {viewSrc === "" && <div style={{ color: "#94A3B8", fontSize: 14 }}>Could not load file.</div>}
              {viewSrc && viewDoc.type && viewDoc.type.startsWith("image/") && (
                <img src={viewSrc} alt={viewDoc.name} style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain", borderRadius: 8 }} />
              )}
              {viewSrc && viewDoc.type === "application/pdf" && (
                <iframe src={makeBlobUrl(viewSrc, "application/pdf")} title={viewDoc.name} style={{ width: "100%", height: "68vh", border: "none" }} />
              )}
              {viewSrc && viewDoc.type && viewDoc.type.startsWith("text/") && (
                <pre style={{ padding: 24, fontSize: 13, color: "#1E293B", whiteSpace: "pre-wrap", wordBreak: "break-word", maxWidth: "100%", textAlign: "left" }}>{atob(viewSrc.split(",")[1] || "")}</pre>
              )}
              {viewSrc && !viewDoc.type.startsWith("image/") && viewDoc.type !== "application/pdf" && !viewDoc.type.startsWith("text/") && (
                <div style={{ textAlign: "center", padding: 40 }}>
                  <div style={{ fontSize: 52, marginBottom: 16 }}>{fileEmoji(viewDoc.type)}</div>
                  <div className="sora" style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>Preview not available</div>
                  <div style={{ color: "#64748B", fontSize: 14, marginBottom: 22 }}>This file type cannot be previewed in the browser.</div>
                  <Btn onClick={() => download(viewDoc)}>⬇️ Download to Open</Btn>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal user={user} onClose={() => setShowSettings(false)} changePassword={changePassword} onMsg={msg} />
      )}

      {toast && <Toast msg={toast.text} type={toast.type} />}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   ADMIN DASHBOARD
══════════════════════════════════════════════════════ */
function AdminApp({ user, onLogout }) {
  const [tab, setTab] = useState("overview");
  const [students, setStudents] = useState([]);
  const [allDocs, setAllDocs] = useState([]);
  const [viewUser, setViewUser] = useState(null);
  const [viewDocs, setViewDocs] = useState([]);
  const [delStudent, setDelStudent] = useState(null);
  const [dlId, setDlId] = useState(null);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [adminViewDoc, setAdminViewDoc] = useState(null);
  const [adminViewSrc, setAdminViewSrc] = useState(null);

  function msg(text, type = "ok") { setToast({ text, type }); setTimeout(() => setToast(null), 3000); }

  async function changePassword(oldPass, newPass) {
    const users = (await DB.get("users")) || [];
    const idx = users.findIndex(u => u.id === user.id);
    if (user.id === "admin_root" && idx === -1) {
      if (oldPass !== "kiran@0315") return "Current password is incorrect.";
      users.push({ id: "admin_root", name: user.name, email: user.email, pass: newPass, role: "admin", joined: user.joined });
      await DB.set("users", users); return null;
    }
    if (idx === -1 || users[idx].pass !== oldPass) return "Current password is incorrect.";
    users[idx].pass = newPass;
    await DB.set("users", users); return null;
  }

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    const all = (await DB.get("users")) || [];
    const studs = all.filter(u => u.role === "student");
    setStudents(studs);
    const docs = [];
    for (const s of studs) {
      const d = (await DB.get("docs_" + s.id)) || [];
      for (const doc of d) docs.push({ ...doc, ownerName: s.name, ownerEmail: s.email, ownerId: s.id });
    }
    setAllDocs(docs);
  }

  async function openUserDocs(s) {
    const d = (await DB.get("docs_" + s.id)) || [];
    setViewDocs(d); setViewUser(s); setTab("view");
  }

  async function adminDownload(doc) {
    setDlId(doc.id);
    const raw = await DB.getRaw(doc.id);
    if (!raw) { msg("File not found.", "err"); setDlId(null); return; }
    const a = document.createElement("a");
    a.href = raw; a.download = doc.name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    msg("Downloading: " + doc.name);
    setDlId(null);
  }

  async function openAdminView(doc) {
    setAdminViewDoc(doc); setAdminViewSrc(null);
    const raw = await DB.getRaw(doc.id);
    setAdminViewSrc(raw || "");
  }

  async function removeStudent() {
    const all = (await DB.get("users")) || [];
    await DB.set("users", all.filter(u => u.id !== delStudent.id));
    const docs = (await DB.get("docs_" + delStudent.id)) || [];
    for (const d of docs) await DB.del(d.id);
    await DB.del("docs_" + delStudent.id);
    msg(`"${delStudent.name}" removed.`);
    setDelStudent(null); loadAll();
  }

  const filtered = students.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.email.toLowerCase().includes(search.toLowerCase()));
  const recent = [...allDocs].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8);
  const totalSz = allDocs.reduce((a, d) => a + (d.size || 0), 0);

  const TABS = [{ id: "overview", icon: "📊", label: "Overview" }, { id: "students", icon: "👥", label: "Students" }, { id: "alldocs", icon: "📁", label: "All Docs" }];

  return (
    <div style={{ minHeight: "100vh", background: "#F1F5F9" }}>
      {/* Admin nav */}
      <nav style={{ background: "#1E3A5F", height: 62, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 24px", position: "sticky", top: 0, zIndex: 50, boxShadow: "0 2px 8px rgba(0,0,0,.15)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 34, height: 34, background: "rgba(255,255,255,.15)", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17 }}>🛡️</div>
          <span className="sora" style={{ fontSize: 17, fontWeight: 800, color: "#fff" }}>
            DocVault <span style={{ fontSize: 11, background: "rgba(255,255,255,.15)", borderRadius: 5, padding: "2px 8px", fontWeight: 600, marginLeft: 4 }}>Admin</span>
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => setShowSettings(true)} title="Settings" style={{ width: 36, height: 36, borderRadius: 9, border: "none", background: "rgba(255,255,255,.15)", cursor: "pointer", fontSize: 17, display: "flex", alignItems: "center", justifyContent: "center" }}>⚙️</button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 10, background: "rgba(255,255,255,.1)" }}>
            <div style={{ width: 26, height: 26, background: "rgba(255,255,255,.25)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 12 }}>
              {user.name[0].toUpperCase()}
            </div>
            <span className="dsk" style={{ fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,.85)" }}>{user.name.split(" ")[0]}</span>
            <span onClick={onLogout} title="Logout" style={{ fontSize: 13, color: "rgba(255,255,255,.7)", cursor: "pointer" }}>↩</span>
          </div>
        </div>
      </nav>

      <div style={{ display: "flex", maxWidth: 1260, margin: "0 auto", padding: "22px 18px", gap: 20 }}>
        {/* Admin sidebar */}
        <aside className="dsk" style={{ width: 200, flexShrink: 0 }}>
          <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", overflow: "hidden" }}>
            {TABS.map(t => {
              const active = tab === t.id;
              return (
                <button key={t.id} onClick={() => setTab(t.id)} style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 9,
                  padding: "12px 16px", border: "none", cursor: "pointer", textAlign: "left",
                  background: active ? "#EFF6FF" : "transparent",
                  color: active ? "#2563EB" : "#475569", fontWeight: active ? 700 : 500, fontSize: 14,
                  borderLeft: active ? "3px solid #2563EB" : "3px solid transparent",
                  transition: "background .15s",
                }}>{t.icon} {t.label}</button>
              );
            })}
          </div>
        </aside>

        {/* Admin main */}
        <main style={{ flex: 1, minWidth: 0 }}>
          {/* Mobile tab strip */}
          <div style={{ display: "flex", gap: 8, marginBottom: 18, overflowX: "auto" }}>
            {TABS.map(t => {
              const active = tab === t.id;
              return (
                <button key={t.id} onClick={() => setTab(t.id)} style={{
                  whiteSpace: "nowrap", borderRadius: 20, border: active ? "none" : "1px solid #E2E8F0",
                  padding: "7px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer",
                  background: active ? "#1E3A5F" : "#fff", color: active ? "#fff" : "#475569",
                  boxShadow: active ? "0 3px 10px rgba(30,58,95,.2)" : "none",
                  transition: "all .15s",
                }}>{t.icon} {t.label}</button>
              );
            })}
          </div>

          {/* OVERVIEW */}
          {tab === "overview" && (
            <div>
              <h2 className="sora" style={{ fontSize: 18, fontWeight: 800, marginBottom: 18 }}>Overview</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12, marginBottom: 24 }}>
                {[
                  { label: "Students", val: students.length, icon: "👨‍🎓", c: "#2563EB", bg: "#EFF6FF" },
                  { label: "Documents", val: allDocs.length, icon: "📄", c: "#059669", bg: "#ECFDF5" },
                  { label: "Storage", val: fmtSize(totalSz), icon: "💾", c: "#D97706", bg: "#FFFBEB" },
                  { label: "Categories", val: 5, icon: "🗂️", c: "#7C3AED", bg: "#F5F3FF" },
                ].map(s => (
                  <div key={s.label} style={{ background: "#fff", borderRadius: 13, border: "1px solid #E2E8F0", padding: "16px 18px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#94A3B8", textTransform: "uppercase", letterSpacing: ".5px" }}>{s.label}</span>
                      <div style={{ width: 30, height: 30, background: s.bg, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15 }}>{s.icon}</div>
                    </div>
                    <div className="sora" style={{ fontSize: 24, fontWeight: 800, color: s.c }}>{s.val}</div>
                  </div>
                ))}
              </div>
              <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", overflow: "hidden" }}>
                <div style={{ padding: "14px 20px", borderBottom: "1px solid #F1F5F9" }}>
                  <h3 className="sora" style={{ fontSize: 15, fontWeight: 800 }}>Recent Uploads</h3>
                </div>
                {recent.length === 0 && <div style={{ padding: "28px 20px", textAlign: "center", color: "#94A3B8", fontSize: 14 }}>No uploads yet.</div>}
                {recent.map((doc, i) => {
                  const m = CAT[doc.cat] || { color: "#64748B", light: "#F1F5F9", icon: "📎" };
                  return (
                    <div key={doc.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", borderBottom: i < recent.length - 1 ? "1px solid #F8FAFC" : "none", transition: "background .15s" }}
                      onMouseEnter={e => e.currentTarget.style.background = "#F8FAFC"}
                      onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                      <div style={{ width: 36, height: 36, background: "#F8FAFC", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19, flexShrink: 0 }}>{fileEmoji(doc.type)}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, color: "#0F172A", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.name}</div>
                        <div style={{ fontSize: 12, color: "#94A3B8" }}>{doc.ownerName} · {fmtDate(doc.at)}</div>
                      </div>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: m.light, color: m.color, borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700, flexShrink: 0 }} className="dsk">{m.icon} {doc.cat}</span>
                      <span style={{ fontSize: 12, color: "#94A3B8", flexShrink: 0 }}>{fmtSize(doc.size)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STUDENTS */}
          {tab === "students" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
                <h2 className="sora" style={{ fontSize: 18, fontWeight: 800 }}>Students ({students.length})</h2>
                <div style={{ position: "relative", width: 230 }}>
                  <span style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", fontSize: 13, color: "#94A3B8" }}>🔍</span>
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
                    style={{ width: "100%", paddingLeft: 32, paddingRight: 12, paddingTop: 8, paddingBottom: 8, borderRadius: 9, border: "1.5px solid #E2E8F0", background: "#F8FAFC", fontSize: 13, outline: "none", color: "#1E293B" }} />
                </div>
              </div>
              {filtered.length === 0 && (
                <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", padding: "48px 32px", textAlign: "center" }}>
                  <div style={{ fontSize: 38, marginBottom: 10 }}>👥</div>
                  <div className="sora" style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>No students yet</div>
                  <div style={{ color: "#64748B", fontSize: 14 }}>Students appear here after they register</div>
                </div>
              )}
              {filtered.length > 0 && (
                <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", overflow: "hidden" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto auto auto", gap: 8, padding: "10px 18px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontSize: 11, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: ".5px" }}>
                    <span>Name</span><span className="dsk">Email</span><span style={{ textAlign: "center" }}>Docs</span><span className="dsk">Joined</span><span>Actions</span>
                  </div>
                  {filtered.map((s, i) => {
                    const dc = allDocs.filter(d => d.ownerId === s.id).length;
                    return (
                      <div key={s.id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto auto auto", gap: 8, padding: "13px 18px", borderBottom: i < filtered.length - 1 ? "1px solid #F8FAFC" : "none", alignItems: "center", transition: "background .15s" }}
                        onMouseEnter={e => e.currentTarget.style.background = "#F8FAFC"}
                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                          <div style={{ width: 32, height: 32, background: "#EFF6FF", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "#2563EB", fontSize: 13, flexShrink: 0 }}>{s.name[0].toUpperCase()}</div>
                          <span style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                        </div>
                        <span className="dsk" style={{ fontSize: 13, color: "#64748B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.email}</span>
                        <div style={{ textAlign: "center" }}>
                          <span style={{ background: "#EFF6FF", color: "#2563EB", borderRadius: 20, padding: "2px 9px", fontSize: 13, fontWeight: 700 }}>{dc}</span>
                        </div>
                        <span className="dsk" style={{ fontSize: 12, color: "#94A3B8" }}>{fmtDate(s.joined)}</span>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button onClick={() => openUserDocs(s)} style={{ background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", borderRadius: 7, padding: "5px 11px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>View</button>
                          <button onClick={() => setDelStudent(s)} style={{ background: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA", borderRadius: 7, padding: "5px 9px", fontSize: 14, cursor: "pointer" }}>🗑</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ALL DOCS */}
          {tab === "alldocs" && (
            <div>
              <h2 className="sora" style={{ fontSize: 18, fontWeight: 800, marginBottom: 18 }}>All Documents ({allDocs.length})</h2>
              {allDocs.length === 0 && <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", padding: "48px 32px", textAlign: "center", color: "#94A3B8" }}>No documents uploaded yet.</div>}
              {allDocs.length > 0 && (
                <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", overflow: "hidden" }}>
                  {allDocs.map((doc, i) => {
                    const m = CAT[doc.cat] || { color: "#64748B", light: "#F1F5F9", icon: "📎" };
                    return (
                      <div key={doc.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", borderBottom: i < allDocs.length - 1 ? "1px solid #F8FAFC" : "none", transition: "background .15s" }}
                        onMouseEnter={e => e.currentTarget.style.background = "#F8FAFC"}
                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <div style={{ width: 36, height: 36, background: "#F8FAFC", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19, flexShrink: 0 }}>{fileEmoji(doc.type)}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.name}</div>
                          <div style={{ fontSize: 12, color: "#94A3B8" }}>{doc.ownerName} · {fmtSize(doc.size)} · {fmtDate(doc.at)}</div>
                        </div>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: m.light, color: m.color, borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700, flexShrink: 0 }} className="dsk">{m.icon} {doc.cat}</span>
                        <button onClick={() => adminDownload(doc)} disabled={dlId === doc.id} style={{ background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", borderRadius: 8, padding: "7px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", flexShrink: 0 }}>
                          {dlId === doc.id ? "⏳" : "⬇️"} Download
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* USER DOCS DRILL-DOWN */}
          {tab === "view" && viewUser && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
                <button className="sora" onClick={() => setTab("students")} style={{ background: "#F1F5F9", border: "none", borderRadius: 9, padding: "8px 14px", cursor: "pointer", fontWeight: 700, fontSize: 14, color: "#475569" }}>← Back</button>
                <div>
                  <h2 className="sora" style={{ fontSize: 17, fontWeight: 800 }}>{viewUser.name}'s Files</h2>
                  <div style={{ fontSize: 13, color: "#94A3B8" }}>{viewUser.email}</div>
                </div>
              </div>
              {viewDocs.length === 0 && <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", padding: "40px", textAlign: "center", color: "#94A3B8" }}>No documents uploaded.</div>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 14 }}>
                {viewDocs.map(doc => {
                  const m = CAT[doc.cat] || { color: "#64748B", light: "#F1F5F9", icon: "📎" };
                  return (
                    <div key={doc.id} style={{ background: "#fff", borderRadius: 14, border: "1px solid #E2E8F0", padding: 18 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                        <div style={{ width: 42, height: 42, background: "#F8FAFC", borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>{fileEmoji(doc.type)}</div>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: m.light, color: m.color, borderRadius: 6, padding: "3px 9px", fontSize: 12, fontWeight: 700 }}>{m.icon} {doc.cat}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4, lineHeight: 1.4, wordBreak: "break-word" }}>{doc.name}</div>
                      <div style={{ fontSize: 12, color: "#94A3B8", marginBottom: 14 }}>{fmtSize(doc.size)} · {fmtDate(doc.at)}</div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => openAdminView(doc)} style={{ flex: 1, padding: "8px 0", fontSize: 13, fontWeight: 700, background: "#F8FAFC", border: "1.5px solid #E2E8F0", borderRadius: 9, color: "#475569", cursor: "pointer", transition: "all .15s" }}
                          onMouseEnter={e => { e.currentTarget.style.background="#EFF6FF"; e.currentTarget.style.color="#2563EB"; e.currentTarget.style.borderColor="#BFDBFE"; }}
                          onMouseLeave={e => { e.currentTarget.style.background="#F8FAFC"; e.currentTarget.style.color="#475569"; e.currentTarget.style.borderColor="#E2E8F0"; }}>
                          👁 View
                        </button>
                        <Btn onClick={() => adminDownload(doc)} disabled={dlId === doc.id} style={{ flex: 1, padding: "8px 0", fontSize: 13 }}>
                          {dlId === doc.id ? "⏳" : "⬇️"}
                        </Btn>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Delete student confirm */}
      {delStudent && (
        <Modal onClose={() => setDelStudent(null)}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
            <h3 className="sora" style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Remove Student?</h3>
            <p style={{ color: "#64748B", fontSize: 14, lineHeight: 1.6, marginBottom: 24 }}>
              <strong>{delStudent.name}</strong> and all their documents will be permanently removed.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <Btn variant="ghost" onClick={() => setDelStudent(null)} style={{ flex: 1 }}>Cancel</Btn>
              <button onClick={removeStudent} style={{ flex: 1, background: "#DC2626", color: "#fff", border: "none", borderRadius: 10, padding: "11px 0", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Remove</button>
            </div>
          </div>
        </Modal>
      )}

      {adminViewDoc && (
        <div onClick={e => { if (e.target === e.currentTarget) { setAdminViewDoc(null); setAdminViewSrc(null); } }} style={{
          position: "fixed", inset: 0, background: "rgba(15,23,42,.6)", display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 200, padding: 20, backdropFilter: "blur(3px)",
        }}>
          <div className="pop" style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 780, maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 64px rgba(0,0,0,.2)", overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 24px", borderBottom: "1px solid #E2E8F0", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span style={{ fontSize: 22 }}>{fileEmoji(adminViewDoc.type)}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="sora" style={{ fontWeight: 800, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{adminViewDoc.name}</div>
                  <div style={{ fontSize: 12, color: "#94A3B8" }}>{fmtSize(adminViewDoc.size)} · {fmtDate(adminViewDoc.at)}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                <Btn small onClick={() => adminDownload(adminViewDoc)} disabled={dlId === adminViewDoc.id}>⬇️ Download</Btn>
                <button onClick={() => { setAdminViewDoc(null); setAdminViewSrc(null); }} style={{ width: 32, height: 32, borderRadius: 8, border: "none", background: "#F1F5F9", cursor: "pointer", fontSize: 15 }}>✕</button>
              </div>
            </div>
            <div style={{ flex: 1, overflow: "auto", background: "#F8FAFC", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 340 }}>
              {!adminViewSrc && adminViewSrc !== "" && <div style={{ color: "#94A3B8", fontSize: 14 }}>Loading preview…</div>}
              {adminViewSrc === "" && <div style={{ color: "#94A3B8", fontSize: 14 }}>Could not load file.</div>}
              {adminViewSrc && adminViewDoc.type && adminViewDoc.type.startsWith("image/") && (
                <img src={adminViewSrc} alt={adminViewDoc.name} style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain", borderRadius: 8 }} />
              )}
              {adminViewSrc && adminViewDoc.type === "application/pdf" && (
                <iframe src={makeBlobUrl(adminViewSrc, "application/pdf")} title={adminViewDoc.name} style={{ width: "100%", height: "68vh", border: "none" }} />
              )}
              {adminViewSrc && adminViewDoc.type && adminViewDoc.type.startsWith("text/") && (
                <pre style={{ padding: 24, fontSize: 13, color: "#1E293B", whiteSpace: "pre-wrap", wordBreak: "break-word", maxWidth: "100%", textAlign: "left" }}>{atob(adminViewSrc.split(",")[1] || "")}</pre>
              )}
              {adminViewSrc && !adminViewDoc.type.startsWith("image/") && adminViewDoc.type !== "application/pdf" && !adminViewDoc.type.startsWith("text/") && (
                <div style={{ textAlign: "center", padding: 40 }}>
                  <div style={{ fontSize: 52, marginBottom: 16 }}>{fileEmoji(adminViewDoc.type)}</div>
                  <div className="sora" style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>Preview not available</div>
                  <div style={{ color: "#64748B", fontSize: 14, marginBottom: 22 }}>This file type cannot be previewed in the browser.</div>
                  <Btn onClick={() => adminDownload(adminViewDoc)}>⬇️ Download to Open</Btn>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <SettingsModal user={user} onClose={() => setShowSettings(false)} changePassword={changePassword} onMsg={(m) => msg(m)} />
      )}

      {toast && <Toast msg={toast.text} type={toast.type} />}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   ROOT
══════════════════════════════════════════════════════ */
export default function App() {
  const [user, setUser] = useState(null);
  return (
    <>
      <style>{STYLES}</style>
      {!user && <LoginPage onLogin={setUser} />}
      {user?.role === "student" && <StudentApp user={user} onLogout={() => setUser(null)} />}
      {user?.role === "admin" && <AdminApp user={user} onLogout={() => setUser(null)} />}
    </>
  );
}
