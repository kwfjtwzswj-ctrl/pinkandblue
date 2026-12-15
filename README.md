# PINK&BLUE

A simple shared to-do app for two. Every task can be a **pink job**, a **blue job**, or anyone's.
It's an installable web app: open the link on any phone, tablet or PC and "Add to Home Screen".

## Run it

```
npm install
cp .env.example .env   # fill in your Supabase URL and anon key
npm run dev
```

Without a `.env` it runs in demo mode: everything stays on that device and sharing is off.

## Set up the database (once)

1. Create a free project at supabase.com.
2. SQL Editor › New query › paste `supabase/schema.sql` › Run.
3. Authentication › URL Configuration: set Site URL to where the app is hosted.
4. Copy Project URL and anon public key (Project Settings › API) into `.env` or your host's environment variables.

## Home Screen widget (optional)

A Claude Home Screen widget can show the open tasks. It reads them from `/api/widget`
(`netlify/functions/widget.mjs`), which needs `supabase/widget.sql` run once in the SQL Editor.
That opens the open tasks' text, colour and due date read-only to anyone with the address.
To turn it off, run `drop function if exists public.widget_tasks();`.

## Deploy

Hosted on Netlify (see netlify.toml). Any static host works. Build command `npm run build`, output folder `dist`,
and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
