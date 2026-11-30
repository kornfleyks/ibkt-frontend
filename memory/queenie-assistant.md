---
name: queenie-assistant
description: Queenie, the in-app assistant (chat bubble): name, icon, how it works, and what must be kept in step when features change
metadata:
  type: project
---

The assistant inside Oriel is called Queenie (renamed from Quinnie on 2026-11-30; the user chose the title "Ask Queenie"). She is Claude with instructions (`server/assistant/instructions.md`) and a guide of 13 Markdown files (`server/assistant/guide/`, about 16,500 words, read from disk on every question). She explains features only: no live data, no actions. The chat is kept in the browser, nothing is stored on the server. Limits and settings are in `docs/assistant.md` (`ASSISTANT_ENABLED`, `ASSISTANT_MODEL`, per-user and daily caps, which reset when the server restarts). It needs `ANTHROPIC_API_KEY` and `ANTHROPIC_WORKSPACE_ID`.

Queenie is the crowned cat in the IBKT logo and the real cat Mia fostered in 2015 (brand guidelines 2026, slides 2, 12 and 22; the file `00. IBKT_Brand_Guidelines_2026.pptx` is in the project root). The bubble uses `src/assets/brand/queenie-mark.png` (the crowned head cut out of the logo, cream button with a plum mark) and `queenie-photo.png` (the real photo, in her greeting). Both are raster images cut from the guidelines file by hand on 2026-11-30. Her own brand PDF "Oriel_18, the stamp and Queenie" was not in the project, so ask Mia for the original logo files if a sharp vector mark is wanted.

**Why:** staff and Mia asked for a helper that explains how Oriel works, and Mia's brief names Ask Queenie as the assistant.
**How to apply:** when a screen or flow changes, update the matching guide file in the same commit (rescue partners are `32-rescue-partners.md`, the cat page and listing check `11-cat-page.md`, forms `22-forms.md`, sign-in and password reset `30-signing-in-and-roles.md`). Use plain text, no dashes, no links or keys, and say "not sure, ask Mia or an Admin" for what the guide does not cover. Mia's brief also wants Queenie to draft adverts, shortlist matches and review transcripts, which is a separate, later feature ([[cat-intake-section2-2026-11-30]]).
