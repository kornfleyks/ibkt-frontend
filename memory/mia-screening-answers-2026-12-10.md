---
name: mia-screening-answers-2026-12-10
description: Mia's answers of 10 Dec 2026 on the AI screening documents: the debrief replaces the Call 1 and Call 2 review, no AI output gives a score or verdict, rules for forms, flights and the listing check
metadata:
  type: project
---

Mia answered the open questions about the three approved screening documents (adoption screening master V1.1, AI instructions, debrief template) on 2026-12-10. These are decisions, not drafts.

**AI output rules (every AI output)**
- No score, risk level, recommendation, suggested next action, "Call 2 required", Positive / Mixed / Negative, or view on approving.
- Call 1 and Call 2 review become one debrief (template sections 1 to 5). "AI concerns" becomes "Outstanding information and follow-up".
- References review: summary and mismatches only. Reference Outcome is filled by a person.
- Brief for Mia: facts and open points only.
- Two approved exceptions: the cat shortlist (up to 3 available cats or pairs, reasons tied to documented needs, points to check, never reserves a cat, seen by everyone who can open the application) and the application form review (call prep for Call 1: summary, gaps, questions, no concerns or verdict).

**Debrief**
- One per applicant, updated after each call. Every version is kept. Each update records what changed, what was clarified and what is still open.
- All staff and volunteers see the whole debrief including section 5. Rescue Partners never see it.
- Section 5 has fields in Oriel exactly as in the template: reviewer and date (automatic), observations, concerns, cat-specific suitability, decision on progression, rationale and conditions. The AI never fills them.
- Word count is requested from the AI but not enforced.
- Oriel fills the "Applicant overview" box from the record, because names are removed before anything goes to the AI.

**Documents the AI checks against:** Gold Standard v1.0, IBKT adoption requirements v1.0 (cited as R1 to R11), the adoption contract, and the cat's own record (Essential / Absolutely no, ideal home, diet). Food is guidance only and is never flagged, but the cat's own diet (for example a prescription food) is checked.

**Form and rule changes**
- Form 2: remove "I would rather cover vet bills myself". A refusal of insurance is flagged for Mia. Renters upload written landlord permission.
- Form 1: indoor only, a catio counts as indoors, garden access or supervised outdoor time is flagged for Mia. Fix the choices to match. Add a required 18 or over tick.
- Listing check: for a cat under one year accept "FIV/FeLV not tested, on veterinary advice".
- Flights: block a cat under six months, add a "not sedated" tick to the flight-day checklist. No parvovirus field.
- The home video is the standard home assessment. Staff can note that a visit was done in person.

**User decisions the same day (on the plan):** all active staff and volunteers can read any debrief and the shortlist, but only Admins and the Case Owner run the AI and fill section 5; flags for Mia also send her a notification; a new debrief version is a draft that a person accepts or discards; "not sedated" is a required step of the flight countdown; the landlord permission stays with the Admin-only ID documents; the in-person home visit note sits on the home video step.

**Built 2026-12-10 (uncommitted, not run against a database):** Form 1 and Form 2 changes, flags (server/applicationFlags, docs/application-flags.md), under six months flight block, "Not Tested, Vet Advice" for FIV and FeLV, not sedated step, home visit note. The database script must be run once for `travel_prep.not_sedated_at` and `application_home_visits`.

**Built 2026-12-10 (uncommitted), steps 2 and 3:** the debrief (docs/debrief.md): server/debrief, server/aiReview rewritten without any verdict, Debrief tab, /debriefs pages, assessment form for section 5. The database script was run for step 1 and must be run again for the `debrief` kind and `application_debrief_assessments`. The Gold Standard v1.0 and requirements v1.0 were found in the parent folder as .docx and copied as text into server/aiReview/documents/. Not touched: the post-adoption AI section (suggested next action), UAE Form 2.

**Why:** the master forbids independent assessment, so the old Call 1 and Call 2 review (score, recommendation, next action) had to go.

**How to apply:** the Gold Standard and requirements text live in server/aiReview/documents/ (copied from Mia's approved .docx files). Update them from a new approved version, do not invent text. See [[feedback-sections-1-2-2026-12-09]] and [[open-questions-2026-12-06]].
