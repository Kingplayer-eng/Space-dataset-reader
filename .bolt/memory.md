# Project memory

## Product intent & audience

- **DataLens** — local-first tool that converts public datasets (PDFs, images of tables/charts, CSV, pasted text) into simple visualizations (bar, pie, histogram) and plain-language insights.
- Includes a rule-based Q&A "Ask" panel that answers questions from the loaded data.
- Hard requirement: **no AI/cloud APIs**; must work fully offline after first load. Targets users analyzing public data without internet or paid services.
- **Zero-knowledge usability is a core goal**: anyone with no data background must be able to understand everything the app shows.
- **Privacy is an explicit, user-facing concern**: the app visibly reassures users their data stays on-device (upload box, saved-files list), not just implied by architecture.

## Brand personality & voice

- Approachable, empowering, data-democratizing tone ("your data, explained simply").
- **Plain-English throughout** — jargon replaced with everyday words: "What it means" instead of "Insights", "Pictures" instead of "Charts", "Typical value"/"Middle value" instead of "Mean"/"Median", "The raw numbers" for the data table.
- Explanations teach while informing (e.g. "that's the average — if every entry shared equally…").
- **Kind, actionable error messages** — say what happened and what to do next, never technical jargon.
- Privacy copy is reassuring and concrete: "stored only on this device", "never uploaded", "erases it for good".
- Space-themed visuals are framed as a friendly motif, not sci-fi gimmick — upload described as where files "take off" so it stays approachable for everyone.

## Visual design & UX direction

- Vite + React + Tailwind, JSX, `lucide-react` icons, `@/` path alias (per `.bolt/prompt`).
- Single-page app: welcome/upload screen ("Make any file make sense") → dashboard with What it means, Pictures, Ask, and The raw numbers tabs.
- **"New here?" guided 3-step explainer** on the front page for first-time users.
- Every chart has a one-line caption teaching how to read it.
- Ask panel: natural-language suggested questions, self-explaining answers, gentle suggestions when a question can't be parsed.
- Charts are hand-drawn SVG (no chart library) for offline rendering; pie charts show hoverable percentages.
- Drag-and-drop upload plus paste-text option; online/offline indicator; saved-datasets library with per-card trash actions (visible on touch screens, not hover-only).
- **Space theme (new)**: fixed full-page backdrop of half-lit Earth (blue oceans, green continents) against dark star-filled space, slightly blurred and dimmed for text readability; subtle twinkling-stars layer added for depth.
- **Two-surface strategy**: welcome/upload screen uses dark glassy panels with light text; the dashboard renders as a frosted-white "control panel" floating over the backdrop so charts/tables stay crisp and readable.
- **Upload drop zone**: stock satellite-over-Earth photo plus a satellite icon above "Click to pick a file" — visually cool and universal, explicitly not space-app-only.
- Header is glassy dark over the backdrop.

## Decisions, constraints & rationale

- Stack: `vite-react`; PDF parsing via a bundled PDF library and OCR via `tesseract.js` v7 (bundled engine + language data) — avoids network dependency.
- "Language understanding" is rule-based/statistical: keyword extraction, basic stats, pattern-matching Q&A — no AI API.
- Service worker caches the app shell; datasets persisted locally on device.
- All charts hand-coded SVG to avoid external chart packages (aligns with no-extra-packages constraint).
- Background/satellite imagery uses free stock photos rather than added packages.
- Two-surface light/dark split chosen so the space backdrop adds drama without hurting chart/table legibility.
- All user-facing copy rewritten for zero-knowledge readability; build and typecheck pass as of last turn.

## Open questions & assumptions

- Assumes OCR quality on photos of charts/tables is acceptable; no accuracy validation done yet.
- Q&A engine handles common question forms (averages, most-frequent categories); coverage of complex queries untested.
- No user authentication — datasets stored locally on device only; keep it that way unless requirements change. Privacy messaging depends on this never changing.
- Whether deletion should offer an "undo" or confirmation step is undecided; current behavior is immediate permanent erase with a note.
- Saved-dataset limits (size, count) not yet defined; large PDFs/image quality thresholds untested.
- Exact palette/typography still inferred from Tailwind defaults; space theme currently uses stock imagery, not custom art — user hasn't confirmed the chosen images.