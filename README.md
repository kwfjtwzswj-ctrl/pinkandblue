# PINK&BLUE

A simple shared to-do app for two. Every job can be a **pink job**, a **blue job**, or anyone's.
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
4. Run `supabase/notes-my-day.sql` the same way for notes on jobs and My Day. (Until then the app keeps them on each device.)
5. Run `supabase/repeating-jobs.sql` the same way for the Repeating jobs list, which stays out of sight until then.
6. Copy Project URL and anon public key (Project Settings › API) into `.env` or your host's environment variables.

## Home Screen widget (optional)

A Claude Home Screen widget can show the open jobs. It reads them from `/api/widget`
(`netlify/functions/widget.mjs`), which needs `supabase/widget.sql` run once in the SQL Editor.
That opens the open jobs' text, colour and due date read-only to anyone with the address.
To turn it off, run `drop function if exists public.widget_tasks();`.

## Deploy

Hosted on Netlify (see netlify.toml). Any static host works. Build command `npm run build`, output folder `dist`,
and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Say a job (Home Screen button)

`#/say` listens and adds what you say as a job, pink or blue by whoever added it. End with a list's name
("Buy milk on Shopping") to put it there; otherwise it goes on **New jobs**, made the first time (rename it any time).
`#/say?text=Buy%20milk` adds that text straight away, which is what the iPhone Shortcut uses.

**iPhone (Shortcuts app)**
1. Open Safari, go to https://pinkandblue-5ksz.netlify.app and sign in once (Safari keeps its own sign-in, separate from the installed app).
2. Shortcuts app › **+** › add **Dictate Text** (set Stop Listening to *After Pause*).
3. Add **URL Encode** (it picks up the Dictated Text).
4. Add **Text**: `https://pinkandblue-5ksz.netlify.app/#/say?text=` then insert the *URL Encoded Text* variable at the end.
5. Add **Open URLs**.
6. Name it "Say a job", then ⋯ › Share › **Add to Home Screen** (pick a pink or blue icon if you like).

**Android**: long-press the installed PINK&BLUE icon and tap **Say a job**, or drag that shortcut onto the Home Screen as its own button.
