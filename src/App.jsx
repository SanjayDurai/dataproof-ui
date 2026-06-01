import { useState, useCallback, useRef } from "react";
import {
  RadialBarChart, RadialBar, PolarAngleAxis, BarChart, Bar,
  XAxis, YAxis, Cell, ResponsiveContainer, Tooltip,
} from "recharts";

/* ============================================================================
   DataProof — self-serve data quality platform UI
   Aesthetic: editorial / instrument. Warm paper background, ink typography,
   a single signal color (vermilion) for alerts. Calm, precise, legible.
   ----------------------------------------------------------------------------
   This component runs in DEMO mode out of the box (mock scan), and shows
   exactly how to call the real FastAPI backend (see runScan / API_BASE).
============================================================================ */

const API_BASE = "https://dataproof-backend.onrender.com";

const INK = "#1a1714";
const PAPER = "#f4f0e8";
const PANEL = "#fbf9f4";
const LINE = "#ddd5c7";
const MUTE = "#8a8175";
const SIGNAL = "#d6451f";   // vermilion — the only alarm color
const GOLD = "#b8893a";
const GREEN = "#5a7d4f";
const BLUE = "#3f6b8c";

const DIM_LABELS = {
  completeness: "Completeness", uniqueness: "Uniqueness", validity: "Validity",
  consistency: "Consistency", timeliness: "Timeliness", integrity: "Integrity",
  custom: "Custom Rules",
};
const SEV_COLOR = { CRITICAL: SIGNAL, HIGH: "#e07a2f", MEDIUM: GOLD, LOW: "#9a9282", INFO: MUTE };
const STATUS_COLOR = { PASS: GREEN, WARN: GOLD, FAIL: SIGNAL };

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Newsreader:ital,opsz@0,6..72;1,6..72&family=JetBrains+Mono:wght@400;500&display=swap');
`;

/* ---------- mock scan (demo mode) ---------- */
function mockScan(project, fileName, instructions) {
  const findings = [
    { dimension: "completeness", severity: "MEDIUM", status: "WARN", column: "email",
      message: '"email" has 40 missing values (8.0%)', metric: 0.08, rule_source: "built-in",
      suggested_fix: "Investigate source extraction; backfill or flag missing rows." },
    { dimension: "completeness", severity: "LOW", status: "WARN", column: "phone",
      message: '"phone" has 12 missing values (2.4%)', metric: 0.024, rule_source: "built-in" },
    { dimension: "uniqueness", severity: "HIGH", status: "FAIL", column: "order_id",
      message: 'Key-like column "order_id" has 5 duplicate values', metric: 5, rule_source: "built-in",
      suggested_fix: "Verify primary key; GROUP BY order_id HAVING COUNT(*)>1." },
    { dimension: "validity", severity: "HIGH", status: "FAIL", column: "amount",
      message: '"amount": 2 unexpected negative values', metric: 2, rule_source: "built-in",
      sample: [-50.0, -30.0], suggested_fix: "Check for ETL sign-flip." },
    { dimension: "validity", severity: "MEDIUM", status: "WARN", column: "email",
      message: '"email": 20 values are not valid emails', metric: 20, rule_source: "built-in",
      sample: ["bad-email", "n/a"] },
    { dimension: "consistency", severity: "LOW", status: "WARN", column: "status",
      message: '"status": inconsistent casing collapses 3 values into 2', metric: 1, rule_source: "built-in" },
    { dimension: "integrity", severity: "MEDIUM", status: "WARN", column: "region",
      message: '"region" is constant across all 500 rows', metric: 1, rule_source: "built-in" },
  ];
  if (instructions && instructions.trim()) {
    findings.push({
      dimension: "custom", severity: "HIGH", status: "FAIL", column: "amount",
      message: '[amount must be > 0] "amount" has 2 values outside [0, ∞]', metric: 2,
      rule_source: "custom", sample: [-50.0, -30.0],
    });
  }
  const profiles = [
    { name: "order_id", dtype: "object", total: 500, nulls: 0, distinct: 495, null_rate: 0, distinct_rate: 0.99 },
    { name: "email", dtype: "object", total: 500, nulls: 40, distinct: 380, null_rate: 0.08, distinct_rate: 0.76 },
    { name: "amount", dtype: "float64", total: 500, nulls: 6, distinct: 490, null_rate: 0.012, distinct_rate: 0.98,
      numeric_stats: { min: -50, max: 99999, mean: 102.4, std: 41.2 } },
    { name: "status", dtype: "object", total: 500, nulls: 0, distinct: 3, null_rate: 0, distinct_rate: 0.006 },
    { name: "region", dtype: "object", total: 500, nulls: 0, distinct: 1, null_rate: 0, distinct_rate: 0.002 },
    { name: "created_at", dtype: "datetime64", total: 500, nulls: 0, distinct: 20, null_rate: 0, distinct_rate: 0.04 },
  ];
  const dims = { completeness: 91, uniqueness: 85, validity: 71, consistency: 98, timeliness: 100, integrity: 93 };
  if (instructions && instructions.trim()) dims.custom = 85;
  return {
    run_id: "run_demo_" + Date.now(), project, source_label: fileName ? `upload:${fileName}` : "demo",
    row_count: 500, column_count: 6, quality_score: instructions?.trim() ? 43 : 51,
    overall_status: "FAIL", dimension_scores: dims, profiles,
    results: groupByDim(findings),
    ai_report: DEMO_AI_REPORT(instructions),
  };
}
function groupByDim(findings) {
  const order = ["completeness", "uniqueness", "validity", "consistency", "timeliness", "integrity", "custom"];
  return order.map((dim) => {
    const fs = findings.filter((f) => f.dimension === dim);
    const status = fs.some((f) => f.status === "FAIL") ? "FAIL" : fs.some((f) => f.status === "WARN") ? "WARN" : "PASS";
    return { check_id: dim, name: DIM_LABELS[dim], dimension: dim, status, findings: fs };
  }).filter((r) => r.dimension !== "custom" || r.findings.length);
}
const DEMO_AI_REPORT = (instr) => `[VERDICT]
This dataset is not yet fit for production use. With a quality score of ${instr?.trim() ? 43 : 51}/100 and two FAIL-level issues, the data would distort any downstream revenue or order-count metrics. Confidence: high — the failures are unambiguous and quantified.

[TOP CONCERNS]
1. order_id is not unique (5 duplicates) — this is a primary-key violation that will fan out joins and double-count orders.
2. amount contains 2 negative values where only positive amounts are valid — a likely ETL sign-flip.
3. email is 8% null and 20 values are malformed — limits any customer-contact use.

[LIKELY ROOT CAUSES]
The duplicate order_ids combined with the negative amounts point to a double-load or merge defect in the upstream pipeline. The constant "region" column suggests a default-fill where the real value was dropped during extraction.

[RECOMMENDED ACTIONS]
1. Block the load; resolve order_id uniqueness first (highest blast radius).
2. Trace the 2 negative amounts to their source rows and fix the sign logic.
3. Add ingestion-time validation for email format and region population.

[WHAT LOOKS GOOD]
Timeliness is clean (data is fresh) and consistency issues are cosmetic (casing only). The numeric distribution of amount is otherwise healthy.`;

/* ---------- small UI atoms ---------- */
const Mono = ({ children, style }) => (
  <span style={{ fontFamily: "'JetBrains Mono', monospace", ...style }}>{children}</span>
);
function Pill({ status }) {
  const c = STATUS_COLOR[status] || MUTE;
  return (
    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 500,
      color: c, border: `1px solid ${c}`, borderRadius: 2, padding: "1px 7px", letterSpacing: 0.5 }}>
      {status}
    </span>
  );
}
function SevDot({ sev }) {
  return <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%",
    background: SEV_COLOR[sev] || MUTE, marginRight: 8, flexShrink: 0 }} />;
}

/* ============================================================================ */
export default function App() {
  const [view, setView] = useState("setup");   // setup | scanning | report
  const [project, setProject] = useState("");
  const [mode, setMode] = useState("file");     // file | db
  const [fileName, setFileName] = useState("");
  const [dbUrl, setDbUrl] = useState("");
  const [dbTable, setDbTable] = useState("");
  const [instructions, setInstructions] = useState("");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const fileRef = useRef();
  const fileObjRef = useRef(null);

  const canScan = project.trim() && (mode === "file" ? fileName : dbUrl && dbTable);

  const runScan = useCallback(async () => {
    setError(""); setView("scanning");
    try {
      if (!API_BASE) {
        // DEMO MODE — simulate latency then mock
        await new Promise((r) => setTimeout(r, 1400));
        setReport(mockScan(project, fileName, instructions));
        setView("report"); setActiveTab("overview");
        return;
      }
      let resp;
      if (mode === "file") {
        const fd = new FormData();
        fd.append("file", fileObjRef.current);
        fd.append("project", project);
        fd.append("instructions", instructions);
        resp = await fetch(`${API_BASE}/api/scan/file`, { method: "POST", body: fd });
      } else {
        resp = await fetch(`${API_BASE}/api/scan/db`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: dbUrl, table: dbTable, project, instructions }),
        });
      }
      if (!resp.ok) throw new Error((await resp.json()).detail || "Scan failed");
      const data = await resp.json();
      setReport(data); setView("report"); setActiveTab("overview");
    } catch (e) {
      setError(String(e.message || e)); setView("setup");
    }
  }, [project, mode, fileName, dbUrl, dbTable, instructions]);

  const ask = useCallback(async () => {
    if (!question.trim()) return;
    setAsking(true); setAnswer("");
    try {
      if (!API_BASE) {
        await new Promise((r) => setTimeout(r, 900));
        setAnswer("Demo mode: connect the backend to ask Claude live questions about this run. The order_id duplicates are the highest-priority issue — they affect the most downstream calculations.");
      } else {
        const resp = await fetch(`${API_BASE}/api/ask`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ run_id: report.run_id, question }),
        });
        const data = await resp.json();
        setAnswer(resp.ok ? data.answer : (data.detail || "Error"));
      }
    } catch (e) { setAnswer(String(e.message || e)); }
    setAsking(false);
  }, [question, report]);

  const reset = () => { setView("setup"); setReport(null); setAnswer(""); setQuestion(""); };

  return (
    <div style={{ minHeight: "100vh", background: PAPER, color: INK,
      fontFamily: "'Newsreader', Georgia, serif", backgroundImage:
      "radial-gradient(circle at 20% 10%, rgba(214,69,31,0.03), transparent 40%)" }}>
      <style>{FONTS}</style>

      {/* masthead */}
      <header style={{ borderBottom: `2px solid ${INK}`, padding: "20px 32px",
        display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
          <h1 style={{ fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 30,
            margin: 0, letterSpacing: -0.5 }}>DataProof</h1>
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: MUTE,
            letterSpacing: 1, textTransform: "uppercase" }}>Quality, examined</span>
        </div>
        {view === "report" && (
          <button onClick={reset} style={btnGhost}>＋ New scan</button>
        )}
      </header>

      {view === "setup" && (
        <SetupView {...{ project, setProject, mode, setMode, fileName, setFileName,
          dbUrl, setDbUrl, dbTable, setDbTable, instructions, setInstructions,
          canScan, runScan, error, fileRef, fileObjRef }} />
      )}
      {view === "scanning" && <ScanningView project={project} />}
      {view === "report" && report && (
        <ReportView {...{ report, activeTab, setActiveTab, question, setQuestion,
          answer, asking, ask }} />
      )}

      <footer style={{ borderTop: `1px solid ${LINE}`, padding: "16px 32px", marginTop: 48,
        fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: MUTE,
        display: "flex", justifyContent: "space-between" }}>
        <span>Six built-in dimensions · plain-English custom rules · AI interpretation</span>
        <span>{API_BASE ? "● live backend" : "○ demo mode"}</span>
      </footer>
    </div>
  );
}

/* ---------- SETUP ---------- */
function SetupView(p) {
  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "44px 32px" }}>
      <div style={{ marginBottom: 36 }}>
        <h2 style={hd}>Run a quality check on your data</h2>
        <p style={{ fontSize: 17, color: "#5c554b", lineHeight: 1.5, margin: 0, maxWidth: 560 }}>
          Bring a database table or a spreadsheet. Every check runs the six core
          dimensions automatically. Add your own rules in plain English — the AI
          turns them into checks and explains what it finds.
        </p>
      </div>

      {/* project name */}
      <Field label="Project name">
        <input value={p.project} onChange={(e) => p.setProject(e.target.value)}
          placeholder="e.g. Retail Orders — Q2" style={input} />
      </Field>

      {/* source toggle */}
      <Field label="Data source">
        <div style={{ display: "flex", gap: 0, border: `1px solid ${LINE}`, borderRadius: 3, overflow: "hidden", width: "fit-content" }}>
          {["file", "db"].map((m) => (
            <button key={m} onClick={() => p.setMode(m)} style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: 13, padding: "9px 22px",
              border: "none", cursor: "pointer", background: p.mode === m ? INK : "transparent",
              color: p.mode === m ? PAPER : INK }}>
              {m === "file" ? "Excel / CSV upload" : "PostgreSQL / MySQL"}
            </button>
          ))}
        </div>
      </Field>

      {p.mode === "file" ? (
        <div onClick={() => p.fileRef.current.click()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0];
            if (f) { p.fileObjRef.current = f; p.setFileName(f.name); } }}
          onDragOver={(e) => e.preventDefault()}
          style={{ border: `1.5px dashed ${p.fileName ? GREEN : LINE}`, borderRadius: 4,
            padding: "32px", textAlign: "center", cursor: "pointer", background: PANEL,
            marginBottom: 26, transition: "border-color .2s" }}>
          <div style={{ fontSize: 15, color: p.fileName ? INK : MUTE }}>
            {p.fileName ? `✓ ${p.fileName}` : "Drop a .xlsx or .csv file, or click to browse"}
          </div>
          <input ref={p.fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }}
            onChange={(e) => { const f = e.target.files[0]; if (f) { p.fileObjRef.current = f; p.setFileName(f.name); } }} />
        </div>
      ) : (
        <div style={{ marginBottom: 26 }}>
          <Field label="Connection URL">
            <input value={p.dbUrl} onChange={(e) => p.setDbUrl(e.target.value)}
              placeholder="postgresql+psycopg2://user:pass@host:5432/dbname" style={{ ...input, fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }} />
          </Field>
          <Field label="Table (or view)">
            <input value={p.dbTable} onChange={(e) => p.setDbTable(e.target.value)}
              placeholder="public.orders" style={{ ...input, fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }} />
          </Field>
          <p style={{ fontSize: 13, color: MUTE, margin: "4px 2px 0" }}>
            Large tables are sampled automatically (up to 100k rows) so checks stay fast.
          </p>
        </div>
      )}

      {/* instructions */}
      <Field label="Custom rules — optional, plain English">
        <textarea value={p.instructions} onChange={(e) => p.setInstructions(e.target.value)}
          rows={4} placeholder={"e.g.\namount must be greater than 0\nstatus must be one of ACTIVE, INACTIVE, PENDING\nevery customer_id must be unique\nshipped_date cannot be in the future"}
          style={{ ...input, resize: "vertical", lineHeight: 1.6 }} />
      </Field>
      <p style={{ fontSize: 13, color: MUTE, margin: "-14px 2px 30px" }}>
        Leave blank to run only the six core dimensions. Anything you write here is
        added on top — the AI translates each line into a concrete check.
      </p>

      {p.error && (
        <div style={{ background: "#fbe9e4", border: `1px solid ${SIGNAL}`, color: SIGNAL,
          padding: "10px 14px", borderRadius: 3, marginBottom: 20, fontSize: 14 }}>
          {p.error}
        </div>
      )}

      <button onClick={p.runScan} disabled={!p.canScan}
        style={{ ...btnPrimary, opacity: p.canScan ? 1 : 0.4, cursor: p.canScan ? "pointer" : "not-allowed" }}>
        Run quality check →
      </button>
    </div>
  );
}

/* ---------- SCANNING ---------- */
function ScanningView({ project }) {
  const steps = ["Loading data", "Profiling columns", "Running six dimensions",
    "Translating custom rules", "AI interpreting results"];
  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "80px 32px", textAlign: "center" }}>
      <div style={{ fontFamily: "'Fraunces', serif", fontSize: 22, marginBottom: 6 }}>
        Examining <em>{project}</em>
      </div>
      <div style={{ width: 32, height: 32, margin: "28px auto", border: `2px solid ${LINE}`,
        borderTopColor: SIGNAL, borderRadius: "50%", animation: "dpspin .8s linear infinite" }} />
      <style>{`@keyframes dpspin{to{transform:rotate(360deg)}}@keyframes dprise{from{opacity:.2}to{opacity:1}}`}</style>
      <div style={{ display: "inline-flex", flexDirection: "column", gap: 8, textAlign: "left" }}>
        {steps.map((s, i) => (
          <div key={s} style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13,
            color: MUTE, animation: `dprise .4s ease ${i * 0.25}s both` }}>
            <span style={{ color: SIGNAL }}>→</span> {s}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- REPORT ---------- */
function ReportView({ report, activeTab, setActiveTab, question, setQuestion, answer, asking, ask }) {
  const sc = report.quality_score;
  const scColor = sc >= 85 ? GREEN : sc >= 65 ? GOLD : SIGNAL;
  const allFindings = report.results.flatMap((r) => r.findings);
  const fails = allFindings.filter((f) => f.status === "FAIL").length;
  const warns = allFindings.filter((f) => f.status === "WARN").length;
  const dimData = Object.entries(report.dimension_scores).map(([k, v]) => ({
    name: DIM_LABELS[k] || k, score: v, fill: v >= 85 ? GREEN : v >= 65 ? GOLD : SIGNAL,
  }));

  const TABS = ["overview", "findings", "ai analysis", "columns"];
  return (
    <div style={{ maxWidth: 1000, margin: "0 auto", padding: "32px" }}>
      {/* headline */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between",
        gap: 24, marginBottom: 8 }}>
        <div>
          <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: MUTE,
            letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 }}>
            {report.source_label} · {report.row_count.toLocaleString()} rows · {report.column_count} columns
          </div>
          <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 32, margin: 0, fontWeight: 600 }}>
            {report.project}
          </h2>
        </div>
        <div style={{ textAlign: "center", flexShrink: 0 }}>
          <div style={{ position: "relative", width: 132, height: 132 }}>
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart innerRadius="72%" outerRadius="100%" data={[{ v: sc, fill: scColor }]}
                startAngle={90} endAngle={-270}>
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="v" cornerRadius={8} background={{ fill: LINE }} />
              </RadialBarChart>
            </ResponsiveContainer>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontFamily: "'Fraunces', serif", fontSize: 38, fontWeight: 700, color: scColor, lineHeight: 1 }}>{sc}</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: MUTE }}>/ 100</span>
            </div>
          </div>
          <Pill status={report.overall_status} />
        </div>
      </div>

      {/* tabs */}
      <div style={{ display: "flex", gap: 4, borderBottom: `1px solid ${LINE}`, marginBottom: 24, marginTop: 16 }}>
        {TABS.map((t) => (
          <button key={t} onClick={() => setActiveTab(t)} style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 12, padding: "9px 16px",
            background: "none", border: "none", cursor: "pointer", textTransform: "uppercase",
            letterSpacing: 0.5, color: activeTab === t ? INK : MUTE,
            borderBottom: activeTab === t ? `2px solid ${SIGNAL}` : "2px solid transparent",
            marginBottom: -1 }}>{t}</button>
        ))}
      </div>

      {activeTab === "overview" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 26 }}>
            <Stat label="Failures" value={fails} color={fails ? SIGNAL : GREEN} />
            <Stat label="Warnings" value={warns} color={warns ? GOLD : GREEN} />
            <Stat label="Checks run" value={report.results.length + " dimensions"} color={INK} />
          </div>
          <SectionTitle>Score by dimension</SectionTitle>
          <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 4, padding: "18px 16px 6px" }}>
            <ResponsiveContainer width="100%" height={Math.max(180, dimData.length * 38)}>
              <BarChart data={dimData} layout="vertical" margin={{ left: 30, right: 30 }}>
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: MUTE, fontFamily: "JetBrains Mono" }} />
                <YAxis type="category" dataKey="name" width={92}
                  tick={{ fontSize: 12, fill: INK, fontFamily: "Newsreader" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "rgba(0,0,0,0.03)" }}
                  contentStyle={{ background: PAPER, border: `1px solid ${LINE}`, fontFamily: "JetBrains Mono", fontSize: 12 }} />
                <Bar dataKey="score" radius={[0, 3, 3, 0]} barSize={18}>
                  {dimData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {activeTab === "findings" && (
        <div>
          {report.results.filter((r) => r.findings.length).map((r) => (
            <div key={r.check_id} style={{ marginBottom: 22 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <h3 style={{ fontFamily: "'Fraunces', serif", fontSize: 17, margin: 0 }}>{r.name}</h3>
                <Pill status={r.status} />
                <span style={{ fontSize: 13, color: MUTE }}>{r.findings.length} finding{r.findings.length > 1 ? "s" : ""}</span>
              </div>
              <div style={{ border: `1px solid ${LINE}`, borderRadius: 4, overflow: "hidden" }}>
                {r.findings.map((f, i) => (
                  <div key={i} style={{ padding: "12px 16px", background: PANEL,
                    borderTop: i ? `1px solid ${LINE}` : "none" }}>
                    <div style={{ display: "flex", alignItems: "center" }}>
                      <SevDot sev={f.severity} />
                      <span style={{ fontSize: 15 }}>{f.message}</span>
                      {f.rule_source === "custom" && (
                        <span style={{ marginLeft: 8, fontFamily: "JetBrains Mono", fontSize: 10,
                          color: BLUE, border: `1px solid ${BLUE}`, borderRadius: 2, padding: "0 5px" }}>YOUR RULE</span>
                      )}
                    </div>
                    {f.sample?.length > 0 && (
                      <div style={{ marginLeft: 15, marginTop: 4, fontFamily: "JetBrains Mono", fontSize: 12, color: MUTE }}>
                        examples: {f.sample.slice(0, 3).map(String).join(", ")}
                      </div>
                    )}
                    {f.suggested_fix && (
                      <div style={{ marginLeft: 15, marginTop: 4, fontSize: 13, color: "#6b6358", fontStyle: "italic" }}>
                        → {f.suggested_fix}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {allFindings.length === 0 && (
            <div style={{ textAlign: "center", padding: 50, color: GREEN, fontSize: 18 }}>
              ✓ No issues found — all dimensions passed cleanly.
            </div>
          )}
        </div>
      )}

      {activeTab === "ai analysis" && (
        <div>
          <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderLeft: `3px solid ${SIGNAL}`,
            borderRadius: 4, padding: "22px 26px", marginBottom: 24 }}>
            {report.ai_report ? parseReport(report.ai_report) : (
              <p style={{ color: MUTE }}>AI report unavailable (backend AI disabled).</p>
            )}
          </div>
          {/* ask */}
          <SectionTitle>Ask about this scan</SectionTitle>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input value={question} onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask()}
              placeholder="e.g. Which issue should we fix first?"
              style={{ ...input, marginBottom: 0 }} />
            <button onClick={ask} disabled={asking} style={{ ...btnPrimary, padding: "0 22px", whiteSpace: "nowrap" }}>
              {asking ? "…" : "Ask"}
            </button>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
            {["Is this safe to load?", "Which issue is most urgent?", "What's the likely root cause?"].map((q) => (
              <button key={q} onClick={() => setQuestion(q)} style={chip}>{q}</button>
            ))}
          </div>
          {answer && (
            <div style={{ background: PAPER, border: `1px solid ${LINE}`, borderLeft: `3px solid ${BLUE}`,
              borderRadius: 4, padding: "16px 20px", fontSize: 15, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
              {answer}
            </div>
          )}
        </div>
      )}

      {activeTab === "columns" && (
        <div style={{ border: `1px solid ${LINE}`, borderRadius: 4, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr style={{ background: PANEL }}>
                {["Column", "Type", "Nulls", "Distinct", "Examples"].map((h) => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.profiles.map((p, i) => (
                <tr key={p.name} style={{ borderTop: `1px solid ${LINE}` }}>
                  <td style={{ ...td, fontWeight: 600 }}>{p.name}</td>
                  <td style={td}><Mono style={{ fontSize: 12, color: MUTE }}>{p.dtype}</Mono></td>
                  <td style={td}>
                    <span style={{ color: p.null_rate > 0.1 ? SIGNAL : p.null_rate > 0 ? GOLD : INK }}>
                      {p.nulls} <Mono style={{ fontSize: 11, color: MUTE }}>({(p.null_rate * 100).toFixed(1)}%)</Mono>
                    </span>
                  </td>
                  <td style={td}>{p.distinct} <Mono style={{ fontSize: 11, color: MUTE }}>({(p.distinct_rate * 100).toFixed(0)}%)</Mono></td>
                  <td style={{ ...td, color: MUTE, fontFamily: "JetBrains Mono", fontSize: 12 }}>
                    {(p.sample_values || []).slice(0, 3).map(String).join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function parseReport(text) {
  return text.split("\n").map((line, i) => {
    const m = line.match(/^\[(.+)\]$/);
    if (m) return <h3 key={i} style={{ fontFamily: "'Fraunces', serif", fontSize: 16, color: SIGNAL,
      margin: "16px 0 6px", fontWeight: 600 }}>{m[1]}</h3>;
    if (!line.trim()) return null;
    return <p key={i} style={{ fontSize: 15, lineHeight: 1.6, margin: "4px 0", color: "#3a342d" }}>{line}</p>;
  });
}

/* ---------- shared bits ---------- */
const Field = ({ label, children }) => (
  <div style={{ marginBottom: 22 }}>
    <label style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: MUTE,
      letterSpacing: 0.8, textTransform: "uppercase", display: "block", marginBottom: 7 }}>{label}</label>
    {children}
  </div>
);
const Stat = ({ label, value, color }) => (
  <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 4, padding: "16px 18px" }}>
    <div style={{ fontFamily: "'Fraunces', serif", fontSize: 26, fontWeight: 700, color }}>{value}</div>
    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: MUTE,
      letterSpacing: 0.8, textTransform: "uppercase", marginTop: 2 }}>{label}</div>
  </div>
);
const SectionTitle = ({ children }) => (
  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: MUTE,
    letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 }}>{children}</div>
);

const hd = { fontFamily: "'Fraunces', serif", fontSize: 30, fontWeight: 600, margin: "0 0 10px" };
const input = { width: "100%", padding: "11px 13px", fontSize: 15, fontFamily: "'Newsreader', serif",
  border: `1px solid ${LINE}`, borderRadius: 3, background: PANEL, color: INK, outline: "none", marginBottom: 0 };
const btnPrimary = { fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 500,
  background: INK, color: PAPER, border: "none", borderRadius: 3, padding: "13px 28px", cursor: "pointer", letterSpacing: 0.5 };
const btnGhost = { fontFamily: "'JetBrains Mono', monospace", fontSize: 12, background: "none",
  border: `1px solid ${INK}`, borderRadius: 3, padding: "7px 14px", cursor: "pointer", color: INK };
const chip = { fontFamily: "'JetBrains Mono', monospace", fontSize: 11, background: PANEL,
  border: `1px solid ${LINE}`, borderRadius: 2, padding: "5px 10px", cursor: "pointer", color: "#5c554b" };
const th = { textAlign: "left", padding: "10px 14px", fontFamily: "'JetBrains Mono', monospace",
  fontSize: 11, color: MUTE, letterSpacing: 0.5, textTransform: "uppercase", fontWeight: 500 };
const td = { padding: "10px 14px" };
