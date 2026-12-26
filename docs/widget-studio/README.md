# Widget Studio

Open **StandBy → Widgets**. **Edit** adds, removes, moves and resizes cards. Choose **2×1** or **2×2** on a task card to enable **List / Board**. **Customize** adjusts the five skins, surface and rim independently, corners, stack previews and the optional hourly reminder. The clock remains the default view.

Use the palette on a Dashboard countdown to select its style, course, subtitle, span, icon and accent. StandBy prioritizes a pinned upcoming exam in the active workspace. The ring counts completed lessons when the course has videos. Otherwise it uses linked tasks or the workspace task ratio. **Prep Sprint** starts a fresh 25-minute timer with the exam title. The title also appears in the session debrief.

Smart Stack starts with four cards. Use its layers button to select two to four. The shortcut editor accepts HTTP and HTTPS addresses. Online favicons use Google’s domain lookup. When a lookup fails the widget keeps its letter tile. Daily Concept reads the workspace’s saved flashcard and formula payloads, or uses a starter deck.

## Browser checks

The screenshots use a disposable local demo profile in headless Chrome. External requests were blocked. The live schedule example uses three temporary time blocks. The checks cover both themes at 1440 × 900 and 390 × 844 CSS pixels.

| Surface | Preview |
| --- | --- |
| Dashboard and countdown palette | [Light](dashboard.png) · [OLED](customizer.png) |
| Desktop widgets | [Light](desktop-light.png) · [OLED](desktop-oled.png) |
| Mobile controls and board | [Light](mobile-light.png) · [OLED](mobile-oled.png) |
| Mobile detail | [Stack and bookmarks](stack.png) · [Cassette and habits](cassette.png) |

The browser checks exercised all four countdown styles, a linked course, a persisted subtitle, the 1,500-second sprint and reload, task completion in Board mode, a habit stamp, a quote change, stack selection and peek controls, shortcut addition and deletion, and a concept flip. The grid and widget checks reported no horizontal overflow.

Additional checks confirmed that the stack responded to wheel and swipe input, a saved formula displayed its expression and hint, and the scratchpad saved its text. The seven protected grid modules mounted with nonzero height. The chime started off and played once when the test clock crossed the hour with the switch enabled. The cassette advanced and returned to the previous track. Each ambient selection updated the mixer and Silent cleared all channels.

For each skin, changing surface opacity left the computed shadow unchanged. Changing the rim left the surface color unchanged. OLED Minimal kept its shadow disabled.

The four protected shell files have the same content hashes as before the upgrade. AppShell.tsx already differed from Git HEAD by four additions and one deletion. The seven protected grid cases and the three launcher extras match their original implementations. MechanicalFlipClock, MultiPhotoFrameView and LumiBuddyView have no working-tree diff.

## Automated checks

Run `npx tsc --noEmit`, `npm run test` and `npm run build`. The test command includes both Vitest and Node’s test runner. The countdown and skin tests use the latter.

TypeScript and the production build passed. All 56 Vitest tests and 268 Node tests passed. The build retained the existing Mermaid annotation and bundle-size warnings.

A new Chrome profile installed the production service worker with 283 unique cached resources after duplicate icon URLs were removed from the install list. After clearing the HTTP cache and switching offline, StandBy reloaded with 11 modules and the Terminal skin. Both cached WAV files decoded successfully at 2.5 and 20 seconds.

The demo checks do not exercise a real Supabase account or third-party media services.
