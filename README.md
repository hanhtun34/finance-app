# ငွေစာရင်း (Finance) — Web Version

Single-file Burmese finance app for GitHub Pages. Open `index.html` — no build step, no server.

## Features
- Wallets: ငွေသား, KBZPay, ဘဏ်အကောင့်, WavePay (KBZPay before WavePay); tap a wallet for edit sheet with ငွေလွှဲ/ဝင်ငွေ/အသုံးစရိတ် preset buttons and balance adjust
- Income / expense / transfer entry, recent transactions, added-time (Asia/Yangon), search, duplicate, delete with undo
- Left-to-Spend + monthly budget, debts (ရရန်/ပေးရန်, ပြန်ရငွေ/ပြန်ဆပ်ငွေ မှတ်ရန်)
- Calendar with Myanmar public holidays (2025–2027), day tap to view/add
- Report: monthly summary, category bars, 🧠 Mind Map, yearly view
- Themes: emerald (default), navy cyan, purple night, light clean
- ✨ Nova popup assistant: finance + general modes, suggestion questions, exact server-style figures computed locally before asking; uses your own Gemini key (Settings), multiple keys with auto-failover, keys hidden in a drawer (last-4 only on delete), model picker (default gemini-3.5-flash-lite)
- Data stays in your browser (localStorage); JSON export/import backup

## Notes
- No API key is embedded — each user adds their own Gemini key in Settings.
- Static version: no cloud sync / server scheduler; data is per-browser unless exported.

- UI/UX audit 2026-12-20: 44px+ tap targets, safe-area nav/Nova, no-overlap long amounts, sheet close button, clearer empty states.
- Profile/login/key audit 2026-12-20: profile name (header chip + Settings), honest static login/sync notice (no password collected), key validation/dedupe, masked key drawer with set-active + confirm delete, clear failover errors (429 quota / 401-403 key / 404 model / 400 request / network timeout), backup export excludes API keys, import validates and preserves keys.

## Supabase Sync Login (2026-12-20)
- Real email/password sign up / login / logout in Settings → ☁️ Login / Cloud Sync, using the same Supabase project as AI Studio (anon/publishable key only embedded; RLS protects rows).
- Explicit Push/Pull with confirmation — never overwrites without asking. API keys never sync.
- Finance payload is stored under `data.finance_web_v1` in the existing `public.ai_studio_sync` row (read-modify-write preserves AI Studio keys in the same row), so no new table is needed if that table exists.
- If Push/Pull says the table is missing, run this once in Supabase SQL Editor:

```sql
create table if not exists public.ai_studio_sync (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.ai_studio_sync enable row level security;
create policy "own row read" on public.ai_studio_sync for select using (auth.uid() = user_id);
create policy "own row write" on public.ai_studio_sync for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.ai_studio_sync to authenticated;
notify pgrst, 'reload schema';
```

## Space parity (2026-12-20)
Home order (total → quick buttons → wallets → recent, plus budget-status card and 6-month chart, balance eye-hide, home card show/hide), tx detail/edit with editable added-time, calendar day tints + debt/recurring marks + collapsible month comparison + daily allowance + holiday list, report Chart view (donut, daily bars, savings rate, vs previous month), recurring entries with catch-up, per-category budgets with 80%/100% alerts, CSV import/export, PIN lock, Nova 6 suggestions with in-panel confirm card and source-figures toggle. Supabase sync login kept; API keys never sync.

## Evening Space parity (2026-12-20)
Money Manager features: payday month-start setting (home/budget/report/Nova use the payday period, calendar stays calendar month), sub-categories (defaults + add/delete in Settings, chips in entry form, sub-category breakdown in Report), recipient field + recipient statistics in Report, credit-card wallets (limit, statement/billing day, due day, owed/available, due warnings, calendar marks, add card in Settings or mark a wallet as credit in its sheet), amount calculator keypad in entry form. 40 animated profile avatars (Settings picker, animated header profile + Nova star). All icons animated (gear/recurring spin, heart beat, bell wiggle, others bob/pulse/sway/bounce; prefers-reduced-motion stops them). Supabase sync login, Nova and masked keys kept; API keys never sync.

## Detailed Space upgrade (2026-12-20, evening)
- **Icon picker:** 264 animated emoji in 11 groups (money, food, transport, home, health, shopping, work, fun, people/donation, nature, symbols) with Myanmar/English search, recents, and custom emoji. Wallet icons and category icons are changeable in Settings → 🎨 Icon များ and from the wallet edit sheet; category icons show in entry chips and transaction rows.
- **Livelier animations:** icon/avatar motion is a bit bigger and ~22% faster (gear/recurring spin, heart beat, bell wiggle; prefers-reduced-motion still stops them).
- **Live sync:** when signed in, local changes auto-push (debounced, hash-gated so plain renders never loop) and remote changes are pulled by 25-second polling fallback (plus on focus/online) — status honestly reads "Synced · Polling", never claims Realtime. Header pill + Settings show status (syncing/offline/error reason/last sync) with an on/off toggle. An open entry form is protected: remote updates wait behind a banner ("အခုပဲ ယူမည်" to take now) and apply when the form closes. Simultaneous edits merge record-by-record (transactions/wallets/debts/recurring, delete tombstones so deletes don't resurrect); only same-record conflicts ask you to choose, nothing is silently overwritten. First start with differing local/cloud data asks Cloud / this device / merge. Remote-update toast shows no amounts. Manual Push/Pull, Nova, and masked keys are kept; API keys never sync; session refresh is attempted on expiry.

## Audit fixes (2026-12-20, evening)
- **Import XSS/schema:** JSON/CSV import is size-capped (5 MB) and schema-validated into an allowlist shape (safe IDs with wallet-reference remapping, enum types, finite amounts, valid dates, capped strings, single-emoji icons, theme/model allowlists). Imported API keys and screen-lock PIN are never imported. Dynamic values in inline handlers are URI-encoded and decoded in handlers; icons/names are escaped.
- **Screen lock honesty:** PIN lock is renamed "Screen Lock (PIN)" and labelled in Settings and on the lock screen as a screen cover only, not data encryption.
- **Save errors:** `localStorage` write failures are caught and prompt to export a backup JSON instead of breaking render silently.
- **Sync stale-overwrite guard:** pushes re-read the cloud row and write conditionally on `updated_at` (ETag-style PATCH; plain insert when no row, never upsert-overwrite). A concurrent AI Studio/Finance update aborts the write for merge on the next cycle instead of being overwritten; AI Studio keys in the shared row are preserved from the fresh row. Manual Push uses the same guard.
- **Settings merge:** live-sync merge now three-way merges settings (profile, budget, category budgets, theme, model, payday, sub-categories, category icons, home cards, etc.) against the last-synced baseline snapshot; object settings merge per sub-key, and genuine both-changed settings ask the user instead of silently dropping one side.
- **Yangon dates:** date defaults (entry form, balance adjustment, recurring, edit added-time) use Asia/Yangon local-date helpers instead of UTC `toISOString()` dates.
- Nova safety `BLOCK_NONE` is kept per the owner's instruction. RLS: verify in the Supabase dashboard that `ai_studio_sync` policies restrict rows to `auth.uid() = user_id` (SQL above); this cannot be checked from the static source.

## Second audit fixes (2026-12-20)
- Debt: name/amount validation, edit/delete, repayment creates a linked wallet income/expense transaction (negative/over-remaining rejected). Editing a debt-linked transaction's amount adjusts the debt's paid total by the difference (rejected if it would go below 0 or above the debt amount).
- Recurring: missed months prompt — add all missed or current only (gap recovery included).
- Import (JSON/CSV): preview first, current data auto-downloaded as a pre-import backup before applying.
- Income/expense remember separate category defaults.
- Nova safety BLOCK_NONE unchanged per owner instruction.

## Drag-to-rearrange design (2026-12-20)
- Home sections (balance, quick actions, wallets, recent, budget, chart) and wallet cards can be rearranged by long-pressing a card to enter edit mode (⠿ handles are hidden by default and only appear in edit mode, with a ✓ ပြီးပြီ button / 9-second auto-exit), then dragging a handle — touch and mouse, with keyboard arrows on the handle. Order is saved (home order syncs as a setting; wallet order is the wallet list order) and can be reset in Settings → 🧩 Design စီစဉ်မှု.
- Nova safety BLOCK_NONE unchanged per owner instruction.

## Receipt scan (2026-12-21)
- Home «🧾 ပြေစာ Scan ဖတ်ရန်» button + collapsed scan panel in the new-transaction form (existing UI/UX otherwise unchanged). Camera or gallery pick (KBZPay/WavePay screenshots work), preview, then «AI နဲ့ ဖတ်ရန်» fills amount, merchant/recipient, date, category, wallet, note and items into the form for review — never auto-saves, and warns on a possible duplicate.
- Unlike the Space (server extraction, no key needed, 50/day), the web version uses your own saved Gemini key(s) from Settings with Nova-style rotation. The photo is sent to Gemini only when «AI နဲ့ ဖတ်ရန်» is tapped and is never stored in the app, localStorage or sync.
