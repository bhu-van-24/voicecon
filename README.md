# Communicate Pro

AI-powered communication trainer with essay, just-a-minute, and read-aloud sessions.
Backend is **Lovable Cloud** (Supabase) and AI runs through the **Lovable AI Gateway**.

## Run locally (VS Code, Antigravity, etc.)

```bash
# 1. Install dependencies
npm install            # or: bun install / pnpm install

# 2. Start the dev server
npm run dev            # opens http://localhost:8080
```

The project ships with a `.env` file containing the public Supabase URL and
publishable key — no extra configuration is required to run the frontend.

### Environment variables

`.env` is auto-generated and contains only **public** keys:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
VITE_SUPABASE_PROJECT_ID=...
```

All AI evaluation calls go through the deployed `evaluate` edge function
which uses the server-side `LOVABLE_API_KEY` — you never need an API key
locally.

## Sessions

- **Essay Writing** – write a 250–300 word essay, get AI feedback.
- **Just a Minute** – speak for 60 seconds on a topic, get fluency/clarity scoring.
- **Read Aloud** – read a displayed sentence aloud, get word-by-word accuracy.
- **Workplace Discussion** – listen, then answer comprehension questions by voice.

## Login

Logins are restricted to `@anurag.edu.in` email addresses.

## Build

```bash
npm run build          # production build
npm run preview        # preview the production build locally
```
