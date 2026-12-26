# LOCUS · Combined QA

All three waves were exercised against the same working tree. The browser checks used a fresh local demo session with external HTTPS requests blocked. Screenshots show demo data.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run test` | 56 Vitest and 263 Node tests passed, zero failures |
| `npm run build` | Production and service worker builds passed. Rollup reported a Mermaid annotation and large chunks. |
| Protected layout files | No edits during these waves. AppShell already had a local diff. Its Git blob hash stayed at `a902d0d6fcef0e9ee73c6edede5c4b03ac0a2f4d`. |

## Responsive checks

| View | Observed result |
| --- | --- |
| [1440 × 900](home-1440.png) | Quote and labeled actions sit above three independent columns. |
| [1024 × 576](home-1024.png) | Priorities and the first Resume action fit above the fold. The action ended at 556.5 px. |
| [512 × 800](home-512.png) and [390 × 844](home-390.png) | Bottom navigation passed pointer hit testing. The dashboard stacked in one column. |
| [Immersive study](study.png) | All four flashcard ratings fit within the 381 px pane. The rightmost button ended at 264 px. |
| [Calendar](agenda.png) | Next month, previous month and Today updated the date at all four widths. Quick Add opened a one-time schedule for the selected day. |
| [Course overview](course.png) | The course card opened Overview. Lessons displayed the tree, the overflow menu exposed Delete, and Resume opened the expected lecture. No course was deleted. |

## Interaction checks

- Planner rejected 09:00–08:30. Tab and Shift+Tab wrapped between Save and Close. Escape closed the modal.
- Habits, Library, Music and Course Hub showed no-match results. Continue Learning displayed the live note and excluded the otherwise equivalent trashed note.
- PDF zoom from 100% to 115% retained pages 2 and 4 at 512 and 1024 px, including after a 100 px scroll into each row. The relative row offset scaled to 115 px. Fixed canvas padding can cause a few pixels of visual variation.
- The video stage measured 327 × 183.94 px at 400 × 642. Mobile Code Studio exposed all four tabs and created an empty Plain Text file. The Batchify streak opened Analytics.

## Coverage limits

Live Supabase writes, provider responses and quota enforcement, actual WebGPU inference, YouTube playback and caption availability, and native share-sheet behavior were not exercised against live services. The local checks covered application behavior and automated tests. The Edge Function source was updated locally and was not deployed.
