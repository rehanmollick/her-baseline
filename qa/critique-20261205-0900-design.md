# Her Baseline: visual polish critique (design pass, 2026-12-05 09:00)

Scope: how it looks and reads only. Captured with Playwright at 1440x900 (prefix `d-`), 1280x720 (`l-`) and 390x844 (`m-`). 144 screenshots taken, about 50 inspected by eye; every one cited below was looked at.

All screenshots live in `/private/tmp/claude-501/s/911288039737/scratchpad/ds/` (called `SS/` below; every path is `SS/<name>.png`).

Coverage gaps, stated up front:
- `/together` after "Acknowledge" at 1440 was not captured standalone (the script could not find the button after "I've called them"); the same state was seen through the guided demo at 1280 (`SS/l-tour06b.png`).
- `/limitations`, `/roadmap`, `/quiet` top and `/patient/R-01` "Hackathon week" were captured but not inspected by eye; nothing below relies on them.
- Hover and focus states were not exercised separately; the one focus rule found in CSS (`:focus-visible` 3px accent outline) is consistent.
- 390 was checked for `/`, `/patient/S-01`, `/mother`, `/together` only.

Overall: the visual language (serif display plus humanist sans, one teal accent, a disciplined four-step status palette, dashed "Simulated" chips) is strong and consistent. The lost points are almost all in three places: fixed bottom chrome eating short viewports, one status pill that does not fit its container, and "above the fold" on the patient page.

---

## 1. The 15 highest-value fixes, in order of impact

### 1. Guided demo at 1280x720: three stacked bottom bars leave about 300px for the product
- Where: guided demo steps 3, 5, 6, 10 at 1280x720. `SS/l-tour05a.png`, `SS/l-tour06b.png`, `SS/l-tour10a.png`, `SS/l-tour03a.png`.
- Wrong: tour strip (90 to 130px) + demo clock (68px) + disclaimer (34px) = 190 to 235px of a 720px viewport, on top of a 56px nav. In step 5 the two phones are cut off at their first card and the button the step tells you to press ("I've called them") is off-screen; in step 10 the tour text runs to 5 lines and the raw PPG chart shows only 140px.
- Fix: while the tour is open and `max-height: 800px`, (a) hide the disclaimer bar (fold "Not a medical device" into the tour strip's eyebrow line), (b) collapse the demo clock to its compact one-line form (the same form used at 390), (c) clamp tour body text to 2 lines with `line-clamp-2` and `text-[0.92rem]`, moving the "Try it" sentence to a `title`/expander. In `components/ui/GuidedTour.tsx`. Target: bottom chrome no more than 120px.

### 2. Primary link buttons render dark text on teal ("Open her phone view")
- Where: `/patient/<id>` at all widths, right column. `SS/d-pS01-routed-s1.png` (button at mid-right).
- Wrong: computed colour is `rgb(20,33,30)` on `rgb(14,90,84)`; roughly 2:1 contrast, and it looks like a disabled button next to the white-on-teal "Acknowledge" directly above it. Cause: the unlayered `a { color: inherit }` in `app/globals.css` (line 140) beats `.btn-primary { color:#fff }` which sits inside `@layer components`. Every `<a class="btn btn-primary">` is affected.
- Fix: move the `a { color: inherit }` rule into `@layer base { ... }`, or add an unlayered `a.btn-primary, a.btn-primary:hover { color:#fff }`.

### 3. The "Level 3: Contact care team | Same day" pill overflows its card
- Where: `/together?patient=S-01` at 1280 (`SS/l-tog-routed-s0.png`, `SS/l-tour05a.png`, `SS/l-tour06b.png`): the pill is cut at "Same" and causes 50px of horizontal page scroll. `/mother` at 1440 and 1280 (`SS/d-mS01-km3.png`, `SS/l-mS01-km3.png`, `SS/d-mS02-severe-s0.png`): the pill pokes 80px out of the right-hand "What the care team sees" card.
- Fix: in those two narrow containers use the medium chip size (the one used in the ward row, about 0.85rem) rather than the page-header size, and give the pill `max-width:100%; flex-wrap:wrap` so the urgency half drops under the level half rather than escaping. Add `overflow-x: clip` on the page wrapper as a belt.

### 4. Patient page: the action is below the fold
- Where: `/patient/S-01` "Routed to care team". 1440: `SS/d-pS01-routed-s0.png` (Acknowledge is not visible; it appears only after a scroll, `SS/d-pS01-routed-s1.png`). 1280x720: `SS/l-pS01-routed-s0.png` (above the fold is the patient header and the key-moment chips; the suggested action shows only its title). `/patient/S-02` is worse because the header is 360px tall (`SS/d-pS02-severe-s0.png`).
- Fix: cut the header from two bands to one. Put Medications / Blood loss / Hemoglobin / Home cuff behind a "More history" disclosure (closed by default), clamp the vignette to 2 lines with `line-clamp-2` plus "more", and reduce header padding to `py-3`. That recovers about 110px (190px on S-02). Also move the Acknowledge box above the "Our rule" box in the action panel so the button sits directly under the headline.

### 5. Ward at 1280x720: hero pushes the list under the clock bar
- Where: `/` at 1280x720, "Severe range" time. `SS/l-home-severe.png`.
- Wrong: the hero card is 190px, the title block 230px; only the top half of the first (red) row is visible and its "Not yet acknowledged" line is hidden behind the demo clock. Also the three-step chip line wraps, leaving a dangling arrow at the end of line one and "Her answers reach a nurse" orphaned on line two.
- Fix: at `max-height: 800px` drop the hero's grey paragraph and set the headline to `1.5rem` so it stays on one line; make the chip row `flex-nowrap` with `text-[0.9rem]` under 1360px (or render arrows as `::before` of chips 2 and 3 so an arrow never ends a line). Place the four stat tiles on the same row as the "Postpartum ward" title and cut the title to `2.25rem`.

### 6. Ward rows: sub-reason truncated mid-word
- Where: `/` at 1440 and 1280, in-care rows. `SS/d-home-severe.png` ("same-day call reco…", "rising heart rate tre…"), `SS/d-tour12a.png`, `SS/d-week-over.png` ("usually 15.6 to 16…").
- Wrong: single-line ellipsis cuts inside a word and inside a number range, in the one column the page says carries "one reason per row".
- Fix: replace `truncate` with `line-clamp-2` on that sub-line (rows already vary in height), or shorten the string by dropping the "Routed for:" prefix so it fits.

### 7. Mother page (desktop): phone content is guillotined with no scroll cue
- Where: `/mother` at 1440 and 1280. `SS/d-mS01-km3.png` (text cut mid-line at the bezel: "If you feel much worse, or cannot reach"), `SS/d-mS02-severe-s0.png` ("band flagged a change and I have" sliced through), `SS/l-mS01-km3.png` (at 720 high the phone ends after two buttons and the 911 line is hidden).
- Fix: add a 28px bottom fade inside the phone screen (`mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent)`) and inner bottom padding equal to the bezel radius so the last line never touches the curve. At `max-height: 800px` shrink the notch block from 60px to 36px and the phone's top padding accordingly, so the call button and the 911 line both fit.

### 8. Play-the-week pause note covers the page it is talking about
- Where: `/` after "Or play the week". `SS/d-week-paused0.png`, `SS/d-week-paused1.png`.
- Wrong: the sticky "Clock paused" bar sits over the "Postpartum ward" title (descenders of the heading show under it) and, once scrolled, over the filter chips and the stat tiles. In `SS/d-week-paused0.png` the whole viewport is also shifted down by about 43px (blank band above the nav, disclaimer pushed off the bottom), which reads as a layout jump at the key moment of the demo.
- Fix: render the pause note in the flow (above the title, pushing content down with a 150ms height transition) or dock it to the top of the demo clock bar, where the tour strip docks. Give it a tinted background (`bg-[var(--level3-soft)]` with the red left rule used on the row) so it reads as tied to the red row. Check whatever `scrollIntoView` call fires at the pause; use `block: "nearest"` so the document does not shift.

### 9. Two competing card emphases: 2px black border versus the soft card
- Where: `/patient/S-01` signal tiles (`SS/d-pS01-routed-s0.png`), `/patient/S-03` (`SS/d-pS03-last-s0.png`), `/quiet` (`SS/l-tour07a.png`, `SS/d-quiet-s1.png`), `/sensor-bio` (`SS/d-sb-s0.png`), `/tonight` (`SS/d-tonight-mid2-s1.png`, `SS/d-tonight-end2-verdict.png`), in-care box (`SS/d-tour09b.png`).
- Wrong: the heavy near-black outline is the loudest thing on each of these screens, louder than the status colours, and it is used for five different meanings (signal that moved, "ignored by design", headline stat, verdict, in-care). On the patient page four black boxes outrank the red suggested-action panel.
- Fix: one emphasis token: `border: 1.5px solid var(--accent)` plus `background: var(--accent-soft)` (the selected-chip look already used everywhere). Reserve near-black for nothing. For moved signals, carry the emphasis with the arrow and value weight, not the frame.

### 10. Patient page "why" panel: four small labels stacked before the headline, and built two ways
- Where: `/patient/S-01` and S-02 (`SS/d-pS01-routed-s0.png`, `SS/d-pS02-severe-s0.png`) versus `/patient/S-03` (`SS/d-pS03-last-s0.png`).
- Wrong: S-01 stacks orange pill, eyebrow, "Simulated" chip, then headline, each on its own line (90px of labels). S-03 puts the eyebrow and chip on one row with the chip right-aligned and the pill inside an inner card. Same component, two layouts.
- Fix: use the S-03 arrangement everywhere: one row `eyebrow ... [SIMULATED]` (`flex justify-between`), then the pill inline before or under the headline. Saves about 50px on S-01 and S-02 and helps fix 4.

### 11. Nightly signals chart: annotations sit on the data
- Where: `/patient/S-01`, chart panel. `SS/d-pS01-routed-s1.png` ("baseline needs 5 nights ›" overlaps the first plot's top-left), `SS/d-pS01-routed-s2.png` ("Demo clock · Nov 30" label is drawn across the pulse-shape line; "screen threshold +2" sits on the dashed line).
- Fix: move "Demo clock · Nov 30" below the x axis under the cursor line (or above the top plot beside the Watch/Check-in flags); give in-plot labels a white halo (`paint-order: stroke; stroke: #fff; stroke-width: 4px`); put "baseline needs 5 nights" in the caption row next to "Flagged by signals".

### 12. Key-moment controls: three designs, and the active state is not reliable
- Where: `/patient` numbered chips (`SS/d-pS01-routed-s0.png`), `/mother` full-width two-column buttons (`SS/d-mS01-km0.png`, `SS/d-mS02-severe-s0.png`), `/together` un-numbered chips (`SS/d-tog-routed-s0.png`, `SS/m-tog-routed-s0.png`).
- Wrong: (a) on `/mother` labels wrap to 2 and 3 lines beside a right-aligned date ("Watch: pulse shape drifted on one night"); (b) in `SS/d-mS01-km0.png` two items look selected at once (filled "Before anything shows" and outlined "Routed to care team"); (c) on `/together` at 1440 no chip is marked current although the clock is exactly on "Routed to care team", while at 390 a different chip ("Check-in sent to her phone") carries an outline.
- Fix: one component. On `/mother` stack the date under the label (`flex-col items-start`, date `text-[0.76rem]`), so no label wraps past 2 lines. Use the patient page's "current" rule (`t >= k.t && t < next`) in all three places, and one selected style (filled accent-soft); keep the outline for `:focus-visible` only.

### 13. Stat tiles lose their baseline when the caption wraps
- Where: `/` at the end of the tour and wherever the first tile's caption is long. `SS/d-tour12a.png` ("3 in care, / acknowledged" wraps; the Contact chip sits 9px higher than the chips in the other three tiles). `/sensor-bio` hero stats (`SS/d-sb-s0.png`): "47" and "8" are about 36px serif, "8,466" about 26px, "13,418" about 48px: three numeral sizes in one row.
- Fix: tiles as `grid grid-rows-[auto_auto_1fr]` with `align-items:start` so chip rows line up, and shorten to "3 in care" (or allow `white-space: nowrap` with `text-[0.8rem]`). On Sensor Bio set the three small tiles to one numeral size.

### 14. `/together`: the two phones do not share a header
- Where: `/together` at 1440. `SS/d-tog-routed-s0.png`.
- Wrong: phone 1 has the logo mark and wordmark at y=356; phone 2 has the wordmark only, 36px lower, in a lighter weight, with an empty band under the notch. Side by side they read as two different builds. Column 3 (care team card) also starts at a different top edge than the phone screens and ends 170px shorter, leaving the grey footnote floating.
- Fix: reuse the mother phone's header component in the hand-off page (same mark, same top padding). Give the third column `align-self: stretch` and pin the footnote to the bottom, or vertically centre the card against the phones.

### 15. Evidence pages: two page grids and long grey notes
- Where: `/sources` is a centred 1070px column (`SS/d-sources-s0.png`); `/model-card`, `/how-it-works`, `/sensor-bio`, `/tonight` are full-width from x=26 (`SS/d-model-card-s0.png`, `SS/d-how-it-works-s0.png`, `SS/d-sb-s0.png`). Inside wide cards the text is capped near 640px, so the right 40% of each card is empty (`SS/d-sources-s0.png`, `SS/d-model-card-s0.png`). `/quiet` ends its table with a 13-line block of small grey text (`SS/d-quiet-s3.png`).
- Fix: one container for all reading pages (`max-w-[72rem] mx-auto`). On `/sources` let list cards use two columns (`md:columns-2`) or narrow the card to the text measure. On `/quiet` break the closing note into 3 short bullets with bold lead-ins, or fold it behind "How to read this table".

---

## 2. Clipped, overlapping, misaligned, truncated, or inconsistent

| Page | Viewport | Element | Screenshot |
|---|---|---|---|
| `/together?patient=S-01` | 1280x720 | Status pill clipped at "Same"; 50px horizontal page overflow | `SS/l-tog-routed-s0.png`, `SS/l-tour05a.png`, `SS/l-tour06b.png` |
| `/mother?patient=S-01`, S-02 | 1440, 1280 | Status pill extends about 80px past the right edge of its card | `SS/d-mS01-km3.png`, `SS/l-mS01-km3.png`, `SS/d-mS02-severe-s0.png` |
| `/patient/S-01` | all | "Open her phone view": dark text on teal (link colour overrides `.btn-primary`) | `SS/d-pS01-routed-s1.png` |
| `/` ward rows | 1440, 1280 | Sub-reason ellipsis mid-word ("reco…", "tre…", "16…") | `SS/d-home-severe.png`, `SS/d-tour12a.png`, `SS/d-week-over.png` |
| `/mother` patient picker | 1440, 1280 | Condition line ellipsis ("rising temp…", "pressure pa…", "breathi…") | `SS/d-mS01-km0.png`, `SS/l-tour03a.png` |
| `/mother` | 1440, 1280 | Phone text sliced by the bezel, no fade or scroll cue | `SS/d-mS01-km3.png`, `SS/d-mS02-severe-s0.png`, `SS/l-mS01-km3.png` |
| `/mother` | 1440, 1280 | "Open Patient S-01 in the clinician view" wraps with a one-word orphan "view" | `SS/d-mS01-km3.png` |
| `/mother` key moments | 1440 | Labels wrap to 3 lines beside the date; two items styled as selected | `SS/d-mS02-severe-s0.png`, `SS/d-mS01-km0.png` |
| `/together` jump chips | 1440 / 390 | No current chip marked at 1440; a different chip outlined at 390 | `SS/d-tog-routed-s0.png`, `SS/m-tog-routed-s0.png` |
| `/together` | 1440 | Phone 2 header lacks the logo mark and sits 36px lower than phone 1 | `SS/d-tog-routed-s0.png` |
| `/` play the week | 1440 | Pause note overlaps the H1 and later the filter chips and stat tiles; viewport shifted 43px | `SS/d-week-paused0.png`, `SS/d-week-paused1.png` |
| `/` | 1280x720 | First ward row half hidden by the demo clock; hero chip row wraps with a dangling arrow | `SS/l-home-severe.png` |
| `/` at severe | 1440 | Third row cut by the clock bar mid-chip (no bottom padding cue) | `SS/d-home-severe.png` |
| `/` stat tiles | 1440 | First tile's chip 9px higher than the other three when its caption wraps | `SS/d-tour12a.png` |
| Guided demo step 12 | 1440 | "Patient S-" / "04" breaks across lines in the tour text (use a non-breaking hyphen or `whitespace-nowrap` on IDs) | `SS/d-tour12a.png` |
| Guided demo step 10 | 1280x720 | Tour text 5 lines; chart y-label clipped to "ulse, in SD" | `SS/l-tour10a.png` |
| `/patient/S-01` chart | 1440 | "Demo clock · Nov 30" label over the pulse-shape line; "baseline needs 5 nights" over the first plot | `SS/d-pS01-routed-s2.png`, `SS/d-pS01-routed-s1.png` |
| `/patient/S-01` | 1440 | Left column ends 110px above the right column: dead band under the chart card | `SS/d-pS01-routed-s2.png` |
| `/patient/S-01` vs S-03 | 1440 | "Why this flagged" header laid out two ways (stacked chips vs one row) | `SS/d-pS01-routed-s0.png`, `SS/d-pS03-last-s0.png` |
| `/patient/S-01` vs S-02 | 1440 | Panel headline with and without a full stop ("...together" / "...nights.") | `SS/d-pS01-routed-s0.png`, `SS/d-pS02-severe-s0.png` |
| `/patient/S-02` after acknowledge | 1440 | "In care" chip shown three times in one viewport | `SS/d-tour09b.png` |
| `/` ward rows | 1440 | Right column reads "Last night scored / 3 h ago" on tall rows and "Scored 2 h ago" on short rows | `SS/d-home-default-s0.png` |
| Nav | 390 | Second tab clipped mid-word ("Mot›") | `SS/m-home-severe.png`, `SS/m-pS01-routed-s0.png` |
| `/sensor-bio` | 1440 | "On this page" chips wrap with a one-chip orphan row; one chip outlined with no stated reason | `SS/d-sb-s0.png` |
| `/sensor-bio` folds | 1440 | Opened fold shows two near-identical headings stacked ("Daytime pulse size" card, then "Daytime pulse amplitude..." card) | `SS/d-sb-folds-s1.png` |
| `/sensor-bio` hero tiles | 1440 | Three numeral sizes in one tile row | `SS/d-sb-s0.png` |
| `/patient/R-01` beat table | 1440 | Table header "BEAT FEATURE (LARGEST CHANGES)" wraps to two lines against one-line neighbours | `SS/d-pR01-mild-s3.png` |
| `/sources` vs other evidence pages | 1440 | Centred narrow container vs full-width left-aligned | `SS/d-sources-s0.png`, `SS/d-model-card-s0.png` |
| `/quiet` | 1440 | 13-line small grey note under the table | `SS/d-quiet-s3.png` |

---

## 3. Best and weakest screens

Leave alone:
1. Mother's app on a phone, both urgency states: `SS/m-mS02-severe-s0.png`, `SS/m-mS01-km3.png`. Clear hierarchy, one primary action, good tap targets, nothing clipped.
2. `/tonight` replay, mid-play and verdict: `SS/d-tonight-mid2-s1.png`, `SS/d-tonight-end2-verdict.png`. The three stacked strips share one time axis, legends are tidy, the side counters update in step. (Only change: the black frame, per fix 9.)
3. The ward at 1440 with a waiting patient: `SS/d-home-severe.png`. The red row, the "1 waiting · 2 in care" tile and the rank order read in two seconds. (Only change: the mid-word truncation, fix 6.) Runner-up: `/how-it-works` three-card diagram, `SS/d-how-it-works-s0.png`.

Weakest:
1. `/together` at 1280x720, especially inside the guided demo: `SS/l-tour05a.png`, `SS/l-tog-routed-s0.png`. Clipped pill, horizontal scroll, phones cut off, target button off-screen.
2. `/patient/<id>` above the fold at 1280x720 and S-02 at 1440: `SS/l-pS01-routed-s0.png`, `SS/d-pS02-severe-s0.png`. History table first, action last, plus the dark-text button.
3. `/mother` on desktop: `SS/d-mS01-km3.png`, `SS/l-mS01-km3.png`. Overflowing pill, guillotined phone, three-line key-moment buttons, truncated picker lines.

---

## 4. Score

- Now: **16 / 20.** A coherent system and a strong first screen at 1440, let down by fit problems at 1280x720 (the size a judge's projector or shared screen is likely to be), one contrast bug on a primary button, and one pill that overflows on two flagship pages.
- With the top 8 fixes: **18.5 / 20.** Fixes 9 to 15 are what would make a 19.
