const form = document.getElementById("researchForm");
const btn = document.getElementById("submitBtn");
const statusEl = document.getElementById("status");
const reportEl = document.getElementById("report");
const listEl = document.getElementById("historyList");
const emptyEl = document.getElementById("historyEmpty");

// Always escape AI/user text before putting it in the page (prevents XSS)
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const list = (items) => `<ul>${(items || []).map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;

function setStatus(msg, type = "") {
  statusEl.className = "status " + type;
  statusEl.innerHTML = msg;
}

function renderReport({ topic, industry, region, result }) {
  const meta = [industry, region].filter(Boolean).join(" in ");
  const comps = (result.competitors || [])
    .map((c) => `<div class="comp"><b>${esc(c.name)}</b><br><span class="muted">Strength:</span> ${esc(c.strength)}<br><span class="muted">Weakness:</span> ${esc(c.weakness)}</div>`)
    .join("");
  const swot = result.swot || {};
  reportEl.innerHTML = `
    <h2 class="report-title">${esc(topic)}${meta ? ` <span class="muted" style="font-size:1rem">(${esc(meta)})</span>` : ""}</h2>
    <div class="glass card"><h3>Summary</h3><p>${esc(result.summary)}</p></div>
    <div class="glass card"><h3>Market size</h3><p>${esc(result.market_size)}</p></div>
    <div class="grid2">
      <div class="glass card"><h3>Trends</h3>${list(result.trends)}</div>
      <div class="glass card"><h3>Target customers</h3>${list(result.target_customers)}</div>
    </div>
    <div class="glass card"><h3>Competitors</h3>${comps}</div>
    <div class="grid2">
      <div class="glass card"><h3 class="s">Strengths</h3>${list(swot.strengths)}</div>
      <div class="glass card"><h3 class="w">Weaknesses</h3>${list(swot.weaknesses)}</div>
      <div class="glass card"><h3 class="o">Opportunities</h3>${list(swot.opportunities)}</div>
      <div class="glass card"><h3 class="t">Threats</h3>${list(swot.threats)}</div>
    </div>
    <div class="glass card"><h3>Recommendations</h3>${list(result.recommendations)}</div>`;
  reportEl.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function loadHistory() {
  try {
    const res = await fetch("/api/reports");
    const items = await res.json();
    emptyEl.style.display = items.length ? "none" : "block";
    listEl.innerHTML = items
      .map((r) => `<li>
        <button class="open" data-id="${esc(r.id)}">${esc(r.topic)}<small>${new Date(r.created_at).toLocaleDateString()}</small></button>
        <button class="del" data-id="${esc(r.id)}" aria-label="Delete report">×</button>
      </li>`)
      .join("");
  } catch { /* history is optional */ }
}

listEl.addEventListener("click", async (e) => {
  const button = e.target.closest("button");
  const id = button && button.dataset.id;
  if (!id) return;
  if (button.classList.contains("del")) {
    await fetch(`/api/reports/${id}`, { method: "DELETE" });
    return loadHistory();
  }
  const res = await fetch(`/api/reports/${id}`);
  if (!res.ok) return setStatus("Could not open that report.", "error");
  renderReport(await res.json());
  setStatus("");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  btn.disabled = true;
  reportEl.innerHTML = "";
  setStatus('<span class="spinner"></span>Researching. This takes about 10-20 seconds.');
  try {
    const res = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: document.getElementById("topic").value,
        industry: document.getElementById("industry").value,
        region: document.getElementById("region").value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Something went wrong.");
    renderReport(data);
    setStatus(data.saved ? "Report saved." : "Report ready. Supabase is not configured, so it was not saved.");
    loadHistory();
  } catch (err) {
    setStatus(esc(err.message), "error");
  } finally {
    btn.disabled = false;
  }
});

loadHistory();
