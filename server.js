
require("dotenv").config();
const express = require("express");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const app = express();

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

// Gemini only
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

// Supabase: only for storing and reading reports
const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
    ? createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_KEY
      )
    : null;

const SYSTEM_PROMPT = `
You are a senior market research analyst.
Return ONE valid JSON object only, without markdown.

Use exactly this structure:
{
  "summary": "2-3 sentence overview",
  "market_size": "Estimated size and growth rate",
  "trends": ["..."],
  "target_customers": ["..."],
  "competitors": [
    {
      "name": "...",
      "strength": "...",
      "weakness": "..."
    }
  ],
  "swot": {
    "strengths": ["..."],
    "weaknesses": ["..."],
    "opportunities": ["..."],
    "threats": ["..."]
  },
  "recommendations": ["..."]
}

Give 3-5 items per list.
Be specific and concise.
Do not invent precise statistics.
Clearly label estimates.
`;

async function callGemini(userPrompt) {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing in .env");
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json"
      }
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.message || "Gemini API error"
    );
  }

  return data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("") || "";
}

function parseJson(text) {
  const cleaned = text
    .replace(/```json|```/g, "")
    .trim();

  return JSON.parse(cleaned);
}

// POST: Generate market research
app.post("/api/research", async (req, res) => {
  try {
    const topic = String(req.body.topic || "").trim();
    const industry = String(req.body.industry || "").trim();
    const region = String(req.body.region || "").trim();

    if (!topic) {
      return res.status(400).json({
        error: "Enter a product, idea, or market to research."
      });
    }

    const prompt = `
Research this market:

Topic: ${topic}
Industry: ${industry || "not specified"}
Region: ${region || "global"}
`;

    const raw = await callGemini(prompt);

    let result;

    try {
      result = parseJson(raw);
    } catch {
      return res.status(502).json({
        error: "Gemini returned an unreadable answer. Try again."
      });
    }

    let id = null;

    if (supabase) {
      const { data, error } = await supabase
        .from("reports")
        .insert({
          topic,
          industry,
          region,
          result
        })
        .select("id")
        .single();

      if (error) {
        console.error("Supabase save failed:", error.message);
      } else {
        id = data.id;
      }
    }

    res.json({
      id,
      topic,
      industry,
      region,
      result,
      saved: Boolean(id)
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: err.message
    });
  }
});

// GET: Report history
app.get("/api/reports", async (req, res) => {
  if (!supabase) return res.json([]);

  const { data, error } = await supabase
    .from("reports")
    .select("id, topic, industry, region, created_at")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    return res.status(500).json({
      error: error.message
    });
  }

  res.json(data);
});

// GET: Individual report
app.get("/api/reports/:id", async (req, res) => {
  if (!supabase) {
    return res.status(404).json({
      error: "Storage is not configured."
    });
  }

  const { data, error } = await supabase
    .from("reports")
    .select("*")
    .eq("id", req.params.id)
    .single();

  if (error) {
    return res.status(404).json({
      error: "Report not found."
    });
  }

  res.json(data);
});

// DELETE: Report
app.delete("/api/reports/:id", async (req, res) => {
  if (!supabase) {
    return res.status(404).json({
      error: "Storage is not configured."
    });
  }

  const { error } = await supabase
    .from("reports")
    .delete()
    .eq("id", req.params.id);

  if (error) {
    return res.status(500).json({
      error: error.message
    });
  }

  res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(
    `Market Research AI running on port ${PORT}`
  );
});

