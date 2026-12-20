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
