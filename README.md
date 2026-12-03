# Market Research AI

Capstone project for Web Technology. Enter a product or market and get an AI-written report
(summary, market size, trends, customers, competitors, SWOT, recommendations).

- **Frontend:** HTML, CSS (glassmorphism), vanilla JavaScript
- **Backend:** Node.js + Express (keeps your API keys off the browser)
- **AI:** Anthropic or Gemini, chosen with an API key
- **Database:** Supabase, used only to store and list saved reports

## Folder structure
```
market-research-ai/
├── public/
│   ├── index.html     page layout
│   ├── style.css      glassmorphism styling
│   └── app.js         form, API calls, rendering
├── supabase/
│   └── schema.sql     creates the `reports` table
├── server.js          Express server + AI + Supabase calls
├── package.json
├── .env.example       copy to .env and add your keys
└── README.md
```

## Setup
1. Install Node.js 18 or newer.
2. In the project folder run: `npm install`
3. **Supabase:** create a free project at supabase.com, open SQL Editor, paste the contents of
   `supabase/schema.sql` and run it. Then copy the Project URL and the `service_role` key
   (Project Settings > API).
4. **AI key:** get a key from Anthropic (console.anthropic.com) or a free Gemini key
   (aistudio.google.com/apikey).
5. Copy `.env.example` to `.env` and fill in: `AI_PROVIDER`, the matching API key,
   `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
6. Run `npm start` and open http://localhost:3000

## How it works
1. Browser sends the topic to `POST /api/research`.
2. Server asks the AI for a JSON report using your API key.
3. Server saves the report in Supabase and returns it.
4. Browser renders the report. Past reports load from `GET /api/reports`.

## Security notes
- Never put API keys in `public/` files or commit `.env`. The `service_role` key must stay on the server.
- All AI text is escaped before display to prevent XSS.

## Ideas to extend
Export report to PDF, compare two markets, user login with Supabase Auth, charts for market size.
