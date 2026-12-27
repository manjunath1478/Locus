# LOCUS Design Constitution (`design.md`)

> Single source of truth for every screen, component, and micro-interaction in **LOCUS** (StudyVibe + Batchify). Read this file before designing or updating any view.

## 1. Primary Genre & Scoped Zones
- **Primary Genre: `Quiet` (Get Study Work Done)**
  - Neutral Warm-Alabaster Light & OLED Dark surfaces, one active accent (`--accent-primary`), typography creates hierarchy, big hero numbers with small quiet labels, generous whitespace.
- **Scoped Secondary Zones (Never Bleed Across Screens):**
  - **`Atmosphere`** — Strictly inside **Focus Sanctuary** (Living Bonsai / Constellation / Lumi Core + ambient sound).
  - **`Character`** — Strictly **Lumi** (voice, avatar, discoveries, and coach lines). Lumi has a job, never passive corner decoration.
  - **`Data`** — Strictly **Daily Readiness & Analytics** (one hero number per card + plain-English coach line).

## 2. Respecting User Customizations (Non-Negotiable)
LOCUS ships user-configurable **Theme Creator**, **Font Style**, **Icon Packs**, and **Lumi Companion** settings.
- Always consume CSS custom properties (`--bg-surface`, `--bg-pill-track`, `--text-primary`, `--text-secondary`, `--text-muted`, `--border-subtle`, `--accent-primary`, `--accent-soft`, `--accent-border`) and theme font classes (`font-display`, `font-mono`, body font).
- **One active system at a time:** never hardcode competing font families, rainbow pill colors, or mismatched icon styles that override the user's chosen theme, font, or icon pack.

## 3. Color & Semantic Restraint
- **Neutral canvas + one accent:** Use `--accent-primary` only for the primary action or active selection.
- **Semantic colors carry meaning only (never decoration):**
  - **Emerald (`emerald-500/600`):** completed quests, saved states, healthy momentum.
  - **Rose (`rose-500/600`):** destructive actions, errors, missed/overdue warnings.
  - **Amber (`amber-500/600`):** gentle caution, streak-at-risk nudges.
- **Zero decorative emojis in UI chrome:** Use crisp icons from the active icon set inside cards, badges, and leaderboards. Plain-text emojis are allowed only in exported share strings (WhatsApp/Discord Proof Cards).

## 4. Spacing, Radius & Motion
- **Spacing scale:** `4 / 8 / 16 / 24 / 32` px (`gap-1`, `gap-2`, `gap-4`, `p-6`, `space-y-8`).
- **Corner radius:** Use LOCUS radius tokens (`rounded-locus-xs`, `rounded-locus-sm`, `rounded-locus-md`, `rounded-locus-lg`) consistently.
- **Motion that settles:** Prefer spring physics (`stiffness: 420–500, damping: 24–30`) and smooth rolling counters (`<RollingNumber />`) over abrupt pops or linear snaps. Always honor `prefers-reduced-motion`.

## 5. Human Voice (Copy Like a Friend on Your Side)
Short, warm, specific. Never robotic system jargon.

1. **Focus Deep Lock:** *"You set this sprint for a reason. Past you wanted this finished."* (Not: *"Tab switch detected!"*)
2. **9:30 PM Streak Nudge:** *"Five quiet minutes tonight keeps your streak alive — no full session needed."* (Not: *"Don't forget to log today!"*)
3. **Ethical Wind-Down:** *"You hit today's mark. Close the tabs, rest well, and pick up fresh tomorrow."* (Not: *"Daily combo claimed."*)
4. **Recovery Day:** *"Light targets are on today. One small win is plenty."* (Not: *"Recovery mode enabled."*)
5. **Prescriptive Error:** *"This YouTube playlist is private. Switch it to Unlisted or paste a single video link."* (Not: *"Something went wrong."*)

## 6. Design the Moments AI Skips
- **Empty State:** Always include a clear 1-tap exit route or quick-start action — never a dead-end grey box.
- **Loading State:** Always name what is happening (*"Reading your study context…"* / *"Focus · 24:12"*) or render a structured skeleton — never a bare mystery spinner.
- **Win State:** Reward real effort with tactile, screenshot-worthy moments (sealed **Study Record Sleeve**, rolling XP/Readiness numbers, and Lumi Discoveries).

## 7. Pre-Ship "Cheap Test" Checklist
Before shipping any screen, verify:
- [ ] Primary job and single loudest hero CTA are unmistakable in 50ms.
- [ ] Uses active theme tokens (Warm-Alabaster / OLED / Theme Creator) with zero decorative rainbow clutter.
- [ ] Respects user-selected Font Style and Icon Pack with consistent stroke weights.
- [ ] Zero raw emojis doing an icon's job in UI chrome.
- [ ] Critical titles use `line-clamp-2` (never blind single-line truncation hiding the topic).
- [ ] Empty, loading, error, and win states are intentionally designed with clear recovery/next actions.
- [ ] Every line of copy sounds like a calm, sharp human collaborator.

## 8. Level 4 Human-Native & Hospitality Craft
- **Human-Native Friction (Protect Real Willpower):** Starting a study sprint or resuming a lecture is always 1-tap instant. Impulsive quitting during an active Deep Lock sprint requires a 1.5s continuous hold (`<HoldToConfirmButton />`).
- **Hospitality Anticipation:** Meet the student where they paused — surface recent paused lecture context and 1-tap subject pre-fill instead of blank forms.
- **Know When NOT to Animate:** Keep high-frequency capture controls (adding tasks, writing notes, toggling checkboxes, seeking video) instant with zero artificial entrance delay. Reserve spring/unwrap delight for genuine completions.
- **Prescriptive Error Recovery:** Never show bare *"Something went wrong"* walls. Diagnose the likely cause (offline, stale update chunk, render snag), reassure the student their local data is safe, and offer a direct 1-tap recovery button.
