require("dotenv").config();
const express = require("express");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const app = express();
app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

const PROVIDER = (process.env.AI_PROVIDER || "anthropic").toLowerCase();

// Supabase is used ONLY for storing/reading saved reports.
const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
    : null;

const SYSTEM_PROMPT = `You are a senior market research analyst. Reply with ONE valid JSON object only, no markdown, no extra text, using exactly this shape:
{
  "summary": "2-3 sentence overview",
  "market_size": "estimated size and growth rate, mention that figures are estimates",
  "trends": ["..."],
  "target_customers": ["..."],
  "competitors": [{"name": "...", "strength": "...", "weakness": "..."}],
  "swot": {"strengths": ["..."], "weaknesses": ["..."], "opportunities": ["..."], "threats": ["..."]},
  "recommendations": ["..."]
}
Give 3-5 items per list. Be specific and concise. Do not invent precise statistics; label estimates clearly.`;

async function callAnthropic(userPrompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is missing in .env");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5",
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Anthropic API error");
  return data.content.map((b) => b.text || "").join("");
}

async function callGemini(userPrompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is missing in .env");
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Gemini API error");
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
}

function parseJson(text) {
  const cleaned = text.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

// POST /api/research -> ask the AI, save to Supabase, return the report
app.post("/api/research", async (req, res) => {
  try {
    const topic = String(req.body.topic || "").trim();
    const industry = String(req.body.industry || "").trim();
    const region = String(req.body.region || "").trim();
    if (!topic) return res.status(400).json({ error: "Enter a product, idea, or market to research." });

    const prompt = `Research this market.\nTopic: ${topic}\nIndustry: ${industry || "not specified"}\nRegion: ${region || "global"}`;
    const raw = PROVIDER === "gemini" ? await callGemini(prompt) : await callAnthropic(prompt);

    let result;
    try { result = parseJson(raw); }
    catch { return res.status(502).json({ error: "The AI returned an unreadable answer. Try again." }); }

    let id = null;
    if (supabase) {
      const { data, error } = await supabase
        .from("reports")
        .insert({ topic, industry, region, result })
        .select("id")
        .single();
      if (error) console.error("Supabase save failed:", error.message);
      else id = data.id;
    }
    res.json({ id, topic, industry, region, result, saved: Boolean(id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reports -> history list
app.get("/api/reports", async (req, res) => {
  if (!supabase) return res.json([]);
  const { data, error } = await supabase
    .from("reports")
    .select("id, topic, industry, region, created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// GET /api/reports/:id -> one saved report
app.get("/api/reports/:id", async (req, res) => {
  if (!supabase) return res.status(404).json({ error: "Storage is not configured." });
  const { data, error } = await supabase.from("reports").select("*").eq("id", req.params.id).single();
  if (error) return res.status(404).json({ error: "Report not found." });
  res.json(data);
});

// DELETE /api/reports/:id
app.delete("/api/reports/:id", async (req, res) => {
  if (!supabase) return res.status(404).json({ error: "Storage is not configured." });
  const { error } = await supabase.from("reports").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Market Research AI running at http://localhost:${port}`));
