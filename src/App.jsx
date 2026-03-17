import { useState, useMemo } from "react";

// ── Cron Parser & Explainer ───────────────────────────────────────────────────
const DAYS_SHORT  = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const DAYS_LONG   = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_LONG  = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function explainField(val, type) {
  if (val === "*") {
    return { en: { minute: "every minute", hour: "every hour", dom: "every day", month: "every month", dow: "every day of the week" }[type] };
  }
  if (val.startsWith("*/")) {
    const n = val.slice(2);
    const unit = { minute: `minute${n>1?"s":""}`, hour: `hour${n>1?"s":""}`, dom: `day${n>1?"s":""}`, month: `month${n>1?"s":""}`, dow: `day${n>1?"s":""}` }[type];
    return { en: `every ${n} ${unit}` };
  }
  if (val.includes(",")) {
    const parts = val.split(",");
    const labels = parts.map(p => formatSingle(p, type));
    return { en: labels.join(", ") };
  }
  if (val.includes("-")) {
    const [a, b] = val.split("-");
    return { en: `${formatSingle(a, type)} through ${formatSingle(b, type)}` };
  }
  if (val.includes("/")) {
    const [range, step] = val.split("/");
    const unit = { minute: "minutes", hour: "hours", dom: "days", month: "months", dow: "days" }[type];
    return { en: `every ${step} ${unit} starting at ${formatSingle(range, type)}` };
  }
  return { en: formatSingle(val, type) };
}

function formatSingle(val, type) {
  const n = parseInt(val);
  if (isNaN(n)) return val;
  if (type === "dow")    return DAYS_LONG[n] || val;
  if (type === "month")  return MONTHS_LONG[n - 1] || val;
  if (type === "hour")   return `${n === 0 ? "12" : n > 12 ? n - 12 : n}:00 ${n < 12 ? "AM" : "PM"}`;
  if (type === "minute") return `minute ${n}`;
  return val;
}

function buildHumanReadable(minute, hour, dom, month, dow) {
  const m  = explainField(minute, "minute").en;
  const h  = explainField(hour,   "hour").en;
  const d  = explainField(dom,    "dom").en;
  const mo = explainField(month,  "month").en;
  const dw = explainField(dow,    "dow").en;

  if (minute === "*" && hour === "*" && dom === "*" && month === "*" && dow === "*")
    return "Runs every minute, all day, every day";

  if (minute === "0" && hour === "0" && dom === "1" && month === "*" && dow === "*")
    return "Runs at midnight on the 1st of every month";

  if (dom === "*" && dow === "*")
    return `Runs at ${m} past ${h}, ${d}, ${mo}`;

  if (dow !== "*" && dom === "*")
    return `Runs at ${m} past ${h}, every ${dw}, ${mo}`;

  return `Runs at ${m} past ${h}, on ${d} of ${mo}, on ${dw}`;
}

// ── Next run times ────────────────────────────────────────────────────────────
function getNextRuns(expression, count = 5) {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return [];
  const [minute, hour, dom, month, dow] = parts;

  const matches = (val, n, min, max) => {
    if (val === "*") return true;
    if (val.startsWith("*/")) return n % parseInt(val.slice(2)) === 0;
    if (val.includes(","))    return val.split(",").map(Number).includes(n);
    if (val.includes("-")) {
      const [a, b] = val.split("-").map(Number);
      return n >= a && n <= b;
    }
    if (val.includes("/")) {
      const [start, step] = val.split("/").map(Number);
      return n >= start && (n - start) % step === 0;
    }
    return parseInt(val) === n;
  };

  const results = [];
  const now = new Date();
  now.setSeconds(0, 0);
  now.setMinutes(now.getMinutes() + 1);

  let cursor = new Date(now);
  let iterations = 0;

  while (results.length < count && iterations < 525600) {
    iterations++;
    const mm  = cursor.getMinutes();
    const hh  = cursor.getHours();
    const dd  = cursor.getDate();
    const mo  = cursor.getMonth() + 1;
    const dw  = cursor.getDay();

    if (matches(month, mo, 1, 12) && matches(dom, dd, 1, 31) && matches(dow, dw, 0, 6) && matches(hour, hh, 0, 23) && matches(minute, mm, 0, 59)) {
      results.push(new Date(cursor));
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return results;
}

function isValidCron(expr) {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const ranges = [[0,59],[0,23],[1,31],[1,12],[0,7]];
  return parts.every((p, i) => {
    if (p === "*") return true;
    if (/^\*\/\d+$/.test(p)) return true;
    if (/^\d+$/.test(p)) { const n = parseInt(p); return n >= ranges[i][0] && n <= ranges[i][1]; }
    if (/^\d+-\d+$/.test(p)) return true;
    if (/^[\d,]+$/.test(p)) return true;
    if (/^\d+\/\d+$/.test(p)) return true;
    return false;
  });
}

// ── Presets ───────────────────────────────────────────────────────────────────
const PRESETS = [
  { label: "Every minute",      icon: "⚡", expr: "* * * * *"      },
  { label: "Every hour",        icon: "🕐", expr: "0 * * * *"      },
  { label: "Every day 9am",     icon: "🌅", expr: "0 9 * * *"      },
  { label: "Every weekday",     icon: "💼", expr: "0 9 * * 1-5"    },
  { label: "Every Monday",      icon: "📅", expr: "0 9 * * 1"      },
  { label: "Daily midnight",    icon: "🌙", expr: "0 0 * * *"      },
  { label: "Every 15 minutes",  icon: "⏱", expr: "*/15 * * * *"   },
  { label: "Every 6 hours",     icon: "🔄", expr: "0 */6 * * *"    },
  { label: "1st of month",      icon: "📆", expr: "0 0 1 * *"      },
  { label: "Every Sunday",      icon: "☀️", expr: "0 10 * * 0"     },
  { label: "Twice daily",       icon: "🔔", expr: "0 8,20 * * *"   },
  { label: "Every 30 min",      icon: "⏰", expr: "*/30 * * * *"   },
];

// ── Field Editor ──────────────────────────────────────────────────────────────
function FieldEditor({ label, value, onChange, type, color, options }) {
  const [mode, setMode] = useState("simple"); // simple | manual

  const isEvery    = value === "*";
  const isStep     = /^\*\/\d+$/.test(value);
  const stepVal    = isStep ? value.slice(2) : "1";
  const isSpecific = !isEvery && !isStep && !value.includes("-");
  const specificVals = isSpecific ? value.split(",").map(Number) : [];

  const toggleSpecific = (n) => {
    let vals = [...specificVals];
    if (vals.includes(n)) vals = vals.filter(v => v !== n);
    else vals = [...vals, n].sort((a,b) => a-b);
    if (vals.length === 0) onChange("*");
    else onChange(vals.join(","));
  };

  return (
    <div style={{ background: "#fff", borderRadius: 16, border: `2px solid ${value === "*" ? "#e5e7eb" : color + "40"}`, padding: "16px", transition: "border-color 0.2s", boxShadow: value !== "*" ? `0 2px 12px ${color}10` : "none" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: value === "*" ? "#d1d5db" : color }} />
          <span style={{ fontSize: 11, fontWeight: 800, color: "#374151", letterSpacing: "2px", textTransform: "uppercase" }}>{label}</span>
        </div>
        <code style={{ fontSize: 13, fontWeight: 800, color: value === "*" ? "#9ca3af" : color, fontFamily: "'IBM Plex Mono', monospace", background: value === "*" ? "#f9fafb" : color + "12", padding: "2px 8px", borderRadius: 6 }}>{value}</code>
      </div>

      {/* Mode toggle */}
      <div style={{ display: "flex", gap: 4, marginBottom: 12, background: "#f9fafb", borderRadius: 8, padding: 3 }}>
        {[["simple","Visual"],["manual","Manual"]].map(([m,lbl]) => (
          <button key={m} onClick={() => setMode(m)} style={{
            flex: 1, padding: "5px", borderRadius: 6, border: "none",
            background: mode === m ? "#fff" : "transparent",
            color: mode === m ? "#111827" : "#9ca3af",
            fontSize: 11, fontWeight: 700, cursor: "pointer", transition: "all 0.15s",
            boxShadow: mode === m ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
          }}>{lbl}</button>
        ))}
      </div>

      {mode === "manual" ? (
        <input value={value} onChange={e => onChange(e.target.value)}
          style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1.5px solid ${color}30`, background: "#fafafa", color: "#111827", fontSize: 13, outline: "none", fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 }}
          onFocus={e => e.target.style.borderColor = color + "80"}
          onBlur={e => e.target.style.borderColor = color + "30"}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {/* Every / step options */}
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={() => onChange("*")} style={{
              flex: 1, padding: "6px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700, transition: "all 0.15s",
              border: `1.5px solid ${isEvery ? color : "#e5e7eb"}`,
              background: isEvery ? color + "10" : "transparent",
              color: isEvery ? color : "#9ca3af",
            }}>Every {label.toLowerCase()}</button>
            <button onClick={() => onChange(`*/${stepVal}`)} style={{
              flex: 1, padding: "6px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700, transition: "all 0.15s",
              border: `1.5px solid ${isStep ? color : "#e5e7eb"}`,
              background: isStep ? color + "10" : "transparent",
              color: isStep ? color : "#9ca3af",
            }}>Every N</button>
          </div>

          {isStep && (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 11, color: "#6b7280" }}>Every</span>
              <input type="number" value={stepVal} min="1"
                onChange={e => onChange(`*/${e.target.value}`)}
                style={{ width: 60, padding: "5px 8px", borderRadius: 7, border: `1.5px solid ${color}30`, background: "#fafafa", color: "#111827", fontSize: 13, fontFamily: "'IBM Plex Mono', monospace", outline: "none", textAlign: "center" }}
              />
              <span style={{ fontSize: 11, color: "#6b7280" }}>{label.toLowerCase()}(s)</span>
            </div>
          )}

          {/* Specific value grid */}
          {options && (
            <div>
              <div style={{ fontSize: 10, color: "#9ca3af", marginBottom: 5 }}>Or pick specific:</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {options.map(({ val, label: lbl }) => {
                  const active = specificVals.includes(val);
                  return (
                    <button key={val} onClick={() => toggleSpecific(val)} style={{
                      padding: "3px 7px", borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: "pointer", transition: "all 0.12s",
                      border: `1.5px solid ${active ? color : "#e5e7eb"}`,
                      background: active ? color + "15" : "#f9fafb",
                      color: active ? color : "#9ca3af",
                    }}>{lbl}</button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function CronBuilder() {
  const [minute, setMinute] = useState("0");
  const [hour,   setHour]   = useState("9");
  const [dom,    setDom]    = useState("*");
  const [month,  setMonth]  = useState("*");
  const [dow,    setDow]    = useState("*");
  const [copied, setCopied] = useState(false);

  const expression = `${minute} ${hour} ${dom} ${month} ${dow}`;
  const valid      = useMemo(() => isValidCron(expression), [expression]);
  const human      = useMemo(() => valid ? buildHumanReadable(minute, hour, dom, month, dow) : "Invalid expression", [minute, hour, dom, month, dow, valid]);
  const nextRuns   = useMemo(() => valid ? getNextRuns(expression) : [], [expression, valid]);

  const loadPreset = (expr) => {
    const [m, h, d, mo, dw] = expr.split(" ");
    setMinute(m); setHour(h); setDom(d); setMonth(mo); setDow(dw);
  };

  const copy = () => {
    navigator.clipboard.writeText(expression);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const minuteOpts = Array.from({length: 12}, (_, i) => ({ val: i*5, label: String(i*5).padStart(2,"0") }));
  const hourOpts   = Array.from({length: 24}, (_, i) => ({ val: i, label: `${i===0?"12":i>12?i-12:i}${i<12?"am":"pm"}` }));
  const domOpts    = Array.from({length: 31}, (_, i) => ({ val: i+1, label: String(i+1) }));
  const monthOpts  = MONTHS_SHORT.map((m, i) => ({ val: i+1, label: m }));
  const dowOpts    = DAYS_SHORT.map((d, i) => ({ val: i, label: d }));

  const FIELDS = [
    { label: "Minute",     value: minute, set: setMinute, type: "minute", color: "#0d9488", options: minuteOpts },
    { label: "Hour",       value: hour,   set: setHour,   type: "hour",   color: "#7c3aed", options: hourOpts   },
    { label: "Day",        value: dom,    set: setDom,    type: "dom",    color: "#ea580c", options: domOpts    },
    { label: "Month",      value: month,  set: setMonth,  type: "month",  color: "#0284c7", options: monthOpts  },
    { label: "Weekday",    value: dow,    set: setDow,    type: "dow",    color: "#16a34a", options: dowOpts    },
  ];

  const formatNextRun = (date) => {
    const now  = new Date();
    const diff = Math.round((date - now) / 60000);
    const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const day  = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    const rel  = diff < 60 ? `in ${diff}m` : diff < 1440 ? `in ${Math.round(diff/60)}h` : `in ${Math.round(diff/1440)}d`;
    return { time, day, rel };
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=Epilogue:wght@400;500;600;700;800;900&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { margin: 0; background: #f0fdf4; }
        button, input { font-family: inherit; cursor: pointer; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: #d1fae5; border-radius: 2px; }
        input::placeholder { color: #d1d5db; }
        @keyframes fadeUp  { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
        @keyframes tick    { 0%{transform:scaleX(0)} 100%{transform:scaleX(1)} }
        .fade-up { animation: fadeUp 0.3s ease forwards; }
      `}</style>

      <div style={{ minHeight: "100vh", background: "#f0fdf4", fontFamily: "'Epilogue', sans-serif", paddingBottom: 60 }}>

        {/* ── Nav ── */}
        <nav style={{ background: "#fff", borderBottom: "1.5px solid #d1fae5", padding: "0 32px", height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 100, boxShadow: "0 1px 0 #d1fae5" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: "linear-gradient(135deg, #065f46, #0d9488)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17 }}>⏰</div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 900, color: "#064e3b", letterSpacing: "-0.5px", fontFamily: "'IBM Plex Mono', monospace" }}>CronForge</div>
              <div style={{ fontSize: 9, color: "#0d9488", letterSpacing: "2.5px", textTransform: "uppercase", marginTop: -2 }}>Cron Expression Builder</div>
            </div>
            <span style={{ fontSize: 10, color: "#0d9488", background: "#0d948812", border: "1px solid #0d948825", padding: "2px 8px", borderRadius: 20, fontWeight: 700, letterSpacing: "1px" }}>DAY 18</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 12px", borderRadius: 20, background: valid ? "#f0fdf4" : "#fef2f2", border: `1px solid ${valid ? "#bbf7d0" : "#fecaca"}` }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: valid ? "#22c55e" : "#ef4444", boxShadow: `0 0 6px ${valid ? "#22c55e" : "#ef4444"}` }} />
              <span style={{ fontSize: 11, color: valid ? "#16a34a" : "#dc2626", fontWeight: 700, fontFamily: "'IBM Plex Mono', monospace" }}>{valid ? "Valid" : "Invalid"}</span>
            </div>
            <button onClick={copy} style={{
              padding: "7px 16px", borderRadius: 10, border: "none",
              background: copied ? "#0d9488" : "#064e3b",
              color: "#fff", fontSize: 12, fontWeight: 700,
              cursor: "pointer", transition: "all 0.2s",
              fontFamily: "'IBM Plex Mono', monospace",
            }}>{copied ? "✓ Copied!" : "↗ Copy"}</button>
          </div>
        </nav>

        <div style={{ maxWidth: 1120, margin: "0 auto", padding: "24px 24px 0" }}>

          {/* ── Expression display ── */}
          <div style={{ background: "#fff", borderRadius: 20, border: "1.5px solid #d1fae5", padding: "20px 24px", marginBottom: 20, boxShadow: "0 2px 16px rgba(13,148,136,0.06)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, flexWrap: "wrap", gap: 10 }}>
              <div style={{ display: "flex", gap: 8 }}>
                {expression.split(" ").map((part, i) => {
                  const colors = ["#0d9488","#7c3aed","#ea580c","#0284c7","#16a34a"];
                  const labels = ["MIN","HR","DOM","MON","DOW"];
                  return (
                    <div key={i} style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 9, color: colors[i], fontWeight: 800, letterSpacing: "1.5px", marginBottom: 3 }}>{labels[i]}</div>
                      <code style={{ fontSize: 18, fontWeight: 800, color: part === "*" ? "#d1d5db" : colors[i], fontFamily: "'IBM Plex Mono', monospace", display: "block", minWidth: 36, textAlign: "center", background: part === "*" ? "#f9fafb" : colors[i] + "10", padding: "4px 8px", borderRadius: 8, border: `1.5px solid ${part === "*" ? "#e5e7eb" : colors[i] + "30"}` }}>{part}</code>
                    </div>
                  );
                })}
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 4 }}>Full expression:</div>
                <code style={{ fontSize: 16, fontWeight: 800, color: "#064e3b", fontFamily: "'IBM Plex Mono', monospace", background: "#f0fdf4", padding: "6px 14px", borderRadius: 10, border: "1.5px solid #bbf7d0" }}>{expression}</code>
              </div>
            </div>
            {/* Human readable */}
            <div style={{ background: "#f0fdf4", borderRadius: 10, padding: "10px 14px", borderLeft: "3px solid #0d9488" }}>
              <div style={{ fontSize: 9, color: "#0d9488", fontWeight: 800, letterSpacing: "1.5px", textTransform: "uppercase", marginBottom: 3 }}>Plain English</div>
              <div style={{ fontSize: 14, color: "#064e3b", fontWeight: 700, lineHeight: 1.5 }}>{human}</div>
            </div>
          </div>

          {/* ── Presets ── */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: "#6b7280", letterSpacing: "2px", textTransform: "uppercase", marginBottom: 10 }}>Quick Presets</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {PRESETS.map(p => {
                const active = expression === p.expr;
                return (
                  <button key={p.label} onClick={() => loadPreset(p.expr)} style={{
                    padding: "6px 13px", borderRadius: 20, fontSize: 11, fontWeight: 700, cursor: "pointer", transition: "all 0.15s",
                    border: `1.5px solid ${active ? "#0d948860" : "#d1fae5"}`,
                    background: active ? "#0d948815" : "#fff",
                    color: active ? "#0d9488" : "#6b7280",
                    display: "flex", alignItems: "center", gap: 5,
                  }}>
                    <span>{p.icon}</span>{p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 20 }}>

            {/* ── Field editors ── */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {FIELDS.map(f => (
                <FieldEditor key={f.label} label={f.label} value={f.value} onChange={f.set} type={f.type} color={f.color} options={f.options} />
              ))}
            </div>

            {/* ── Right panel ── */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

              {/* Next runs */}
              <div style={{ background: "#fff", borderRadius: 18, border: "1.5px solid #d1fae5", padding: "18px", boxShadow: "0 2px 12px rgba(13,148,136,0.05)" }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: "#0d9488", letterSpacing: "2px", textTransform: "uppercase", marginBottom: 14 }}>Next 5 Runs</div>
                {valid && nextRuns.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {nextRuns.map((run, i) => {
                      const { time, day, rel } = formatNextRun(run);
                      return (
                        <div key={i} className="fade-up" style={{ animationDelay: `${i * 0.05}s`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", borderRadius: 10, background: i === 0 ? "#f0fdf4" : "#f9fafb", border: `1px solid ${i === 0 ? "#bbf7d0" : "#f0f0f0"}` }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 800, color: i === 0 ? "#064e3b" : "#374151", fontFamily: "'IBM Plex Mono', monospace" }}>{time}</div>
                            <div style={{ fontSize: 10, color: "#9ca3af" }}>{day}</div>
                          </div>
                          <span style={{ fontSize: 10, color: i === 0 ? "#0d9488" : "#9ca3af", background: i === 0 ? "#bbf7d0" : "#f0f0f0", padding: "2px 8px", borderRadius: 20, fontWeight: 700 }}>{rel}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ color: "#d1d5db", fontSize: 12, textAlign: "center", padding: "20px 0" }}>Fix the expression to see next runs</div>
                )}
              </div>

              {/* Quick reference */}
              <div style={{ background: "#fff", borderRadius: 18, border: "1.5px solid #d1fae5", padding: "18px" }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: "#0d9488", letterSpacing: "2px", textTransform: "uppercase", marginBottom: 12 }}>Syntax Reference</div>
                {[
                  { sym: "*",    desc: "Any / every value"      },
                  { sym: "*/n",  desc: "Every n units"          },
                  { sym: "n",    desc: "Specific value"         },
                  { sym: "n,m",  desc: "Multiple values"        },
                  { sym: "n-m",  desc: "Range of values"        },
                  { sym: "n/s",  desc: "Start at n, step by s"  },
                ].map(({ sym, desc }) => (
                  <div key={sym} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
                    <code style={{ fontSize: 12, fontWeight: 700, color: "#0d9488", fontFamily: "'IBM Plex Mono', monospace", background: "#f0fdf4", padding: "2px 8px", borderRadius: 6, minWidth: 52, textAlign: "center" }}>{sym}</code>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>{desc}</span>
                  </div>
                ))}
              </div>

              {/* Field ranges */}
              <div style={{ background: "#fff", borderRadius: 18, border: "1.5px solid #d1fae5", padding: "18px" }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: "#0d9488", letterSpacing: "2px", textTransform: "uppercase", marginBottom: 12 }}>Field Ranges</div>
                {[
                  { field: "Minute",  range: "0–59",  color: "#0d9488" },
                  { field: "Hour",    range: "0–23",  color: "#7c3aed" },
                  { field: "Day",     range: "1–31",  color: "#ea580c" },
                  { field: "Month",   range: "1–12",  color: "#0284c7" },
                  { field: "Weekday", range: "0–6 (Sun–Sat)", color: "#16a34a" },
                ].map(({ field, range, color }) => (
                  <div key={field} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <div style={{ width: 7, height: 7, borderRadius: "50%", background: color }} />
                      <span style={{ fontSize: 12, color: "#374151", fontWeight: 600 }}>{field}</span>
                    </div>
                    <code style={{ fontSize: 11, color: color, fontFamily: "'IBM Plex Mono', monospace", background: color + "10", padding: "1px 7px", borderRadius: 5 }}>{range}</code>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{ textAlign: "center", marginTop: 50, fontSize: 10, color: "#bbf7d0", letterSpacing: "2px", textTransform: "uppercase" }}>
          CronForge · Day 18 of 30 · #VibeCoding
        </div>
      </div>
    </>
  );
}