# UI/UX Upgrades v1

Saved October 7, 2026. This is the completion report and testing handoff for Becquerel's first prioritized UI/UX implementation pass.

Items 1–42 were reported Completed at the end of implementation. That status means the implementation was delivered; it does not mean every recommended manual test below has passed. Item 43 is explicitly deferred.

Repository: `TNielsonMD/becquerel`

Local workspace: `/Users/Gabimaru/Downloads/R-AID/Initial Repo`

Preview address at handoff: `http://localhost:3000/revisions` (restart the local server if needed).

Supporting implementation details: [UI/UX implementation log](ui-ux-implementation-log.md).

## Instructions for a future testing session

Review the current repository and applicable AGENTS.md before testing. Read the relevant installed Next.js documentation before modifying code. Validate the existing upgrades first; do not mechanically reimplement them. Use explicitly synthetic reports for clinical workflow tests. Preserve the user's real Library content and existing unrelated changes. Do not implement Item 43 unless the user separately authorizes it.

Record each test's result, viewport/theme/font settings, reproduction steps, expected versus actual behavior, and any fixes. Distinguish implementation completion from verified test coverage. If fixes are made, run the relevant tests and normal production build again.

## Completion report

## Item 1

**Description**

Prevent unresolved instructions entering reports.

**What it looked like before**

Advisory replacements could be applied directly.

**What it looks like now**

contradictions, image-confirmation/possible edits, and recognized advisory wording require explicit final wording in a native modal. Application checks exact source and rechecks the report snapshot. Impression application no longer applies Findings edits implicitly, and advisory impressions require resolution too. Clinical recommendations are not blanket-blocked.

Status: Completed.

**Any additional testing needed**

Broader clinical prose testing of conservative advisory detection.

## Item 2

**Description**

Accurate review states.

**What it looked like before**

Empty or outdated results could appear reassuring.

**What it looks like now**

visible states distinguish waiting, ready, reviewing, completed, changed, and failed. Manual source changes invalidate analysis and in-flight request generations. Empty cards only claim no issues for completed current analysis. Submitted baseline is refreshed on each review. Lazy learning is generation-scoped.

Status: Completed.

**Any additional testing needed**

Delayed requests, failures, and source changes during processing.

## Item 3

**Description**

Preserve drafts through navigation.

**What it looked like before**

Internal navigation could lose workspace content.

**What it looks like now**

a root-layout client provider retains drafts/results/context/chat/panel presentation in tab-local RAM across internal routes. No browser storage, database, or report history is introduced. Refresh/closing the tab clears it; user change/sign-out clears the scope. Navigation interrupts streaming turns and requires interrupted report analysis to be rerun. Explicit topic links take precedence over cached learning content.

Status: Completed.

**Any additional testing needed**

Sign-out and account-switch scenarios.

## Item 4

**Description**

Visible, reversible application.

**What it looked like before**

Applied changes lacked clear confirmation and Undo.

**What it looks like now**

exact before/after changes are held in RAM for sequential Undo; manual changes clear undo to prevent overwriting user text. Successful applications display the affected operation and an editor accent. Applied controls disable repeat application. Undo restores applicability; application history survives internal navigation.

Status: Completed.

**Any additional testing needed**

Multiple consecutive applications and Undo after navigation.

## Item 5

**Description**

Identify Becqi case context.

**What it looked like before**

Conversation context transitions were unclear.

**What it looks like now**

current context and transcript transitions show a session-local Case number and report version. Existing per-turn snapshots are used, without adding clinical content or UUIDs to the visible labels. General conversation is explicitly distinguished.

Status: Completed.

**Any additional testing needed**

Long conversations spanning multiple cases.

## Item 6

**Description**

Render Becqi formatting.

**What it looked like before**

Tables and quotations could expose Markdown syntax.

**What it looks like now**

semantic Markdown tables adapt to stacked labeled cells in narrow panels; quotations, headings, lists, emphasis, safe links, and escaped code remain readable without rendering raw HTML.

Status: Completed.

**Any additional testing needed**

Unusually wide streamed tables and screen-reader reading order.

## Item 7

**Description**

Improve narrower reporting layouts.

**What it looked like before**

Stacking required substantial scrolling between source and results.

**What it looks like now**

compact desktops keep a sticky bounded report beside stacked results; phones bound the report editor and expose sticky section links. Wide three-column layout is preserved.

Status: Completed.

**Any additional testing needed**

Physical mobile keyboards and landscape devices.

## Item 8

**Description**

Independent Learn search.

**What it looked like before**

Search required generated case-linked content.

**What it looks like now**

existing authorized article search runs without a case or generated topics. Results precede case-empty states; stale query responses are discarded. Failures are visible with retry guidance, and search can be cleared.

Status: Completed.

**Any additional testing needed**

Search outages and rapid query replacement.

## Item 9

**Description**

Open Becqi learning resources.

**What it looked like before**

Topic cards primarily offered saving.

**What it looks like now**

both typed learning resources and legacy topic cards link directly to the existing internal topic route, independently of Save/Saved. Article cards use Open article. Links use client navigation, preserving the working report.

Status: Completed.

**Any additional testing needed**

None.

## Item 10

**Description**

Larger review-mode controls.

**What it looked like before**

Consequential labels and targets were very small.

**What it looks like now**

36–38px minimum targets, 12–13px scaled labels, retained blue selected state and aria-pressed. Descriptions explain scope and existing mode-switch clearing behavior; header wraps rather than shrinking labels.

Status: Completed.

**Any additional testing needed**

Largest typography preference on touch devices.

## Item 11

**Description**

Readable text minimums.

**What it looked like before**

Feedback, metadata, and teaching text could be tiny.

**What it looks like now**

shared supporting/metadata tokens plus scoped 12px metadata/control and 13–14px teaching-content floors. Larger preferences still scale; headings and primary clinical hierarchy are retained. Administrative database layouts are outside this reporting audit.

Status: Completed.

**Any additional testing needed**

All font families and text-size preferences.

## Item 12

**Description**

Accessible mobile navigation names.

**What it looked like before**

Hidden text could remove home/account names.

**What it looks like now**

brand home link and account menu have persistent explicit accessible names when mobile CSS hides their visible text. Settings already has an explicit name; Review/Learn retain visible text.

Status: Completed.

**Any additional testing needed**

Physical-phone screen readers.

## Item 13

**Description**

Connect the learning journey.

**What it looked like before**

Discovering, reading, saving, and revisiting felt disconnected.

**What it looks like now**

direct Library access from Learn/Becqi, separate topic reading from inline details, consistent topic/article opening. Internal topic query changes update the learning view even when the workspace component remains mounted. Existing saved collection routes complete revisit navigation.

Status: Completed.

**Any additional testing needed**

Multiple-resource save/open/revisit sessions.

## Item 14

**Description**

Stable Review action.

**What it looked like before**

One primary control changed between Paste, Review, and Clear.

**What it looks like now**

Review always remains the primary action; Reviewing reflects its active state. Paste and Clear are separate secondary utilities. Paste cannot overwrite nonempty text, and existing asynchronous clipboard guards remain intact.

Status: Completed.

**Any additional testing needed**

Clipboard permission refusal.

## Item 15

**Description**

Accurate working-document label.

**What it looked like before**

Editable content was labeled Original Report.

**What it looks like now**

Working report accurately labels the editable document. A bounded read-only disclosure exposes the latest submitted baseline without durable storage or complex history.

Status: Completed.

**Any additional testing needed**

None.

## Item 16

**Description**

Descriptive collapsed edits.

**What it looked like before**

Rows mainly showed section/category metadata.

**What it looks like now**

collapsed edits lead with their existing explanatory issue sentence, bounded to 120 characters; source/category/severity are supporting metadata. No new clinical inference or model generation is introduced.

Status: Completed.

**Any additional testing needed**

Title quality across diverse generated edits.

## Item 17

**Description**

Inspect impressions before applying.

**What it looked like before**

Application remained available with content hidden.

**What it looks like now**

collapsed/focused layouts expose Inspect impression, which reveals the proposal without applying it. Apply impression becomes available only after content is visible; advisory resolution remains required.

Status: Completed.

**Any additional testing needed**

Keyboard application from focused Becqi mode.

## Item 18

**Description**

Clarify destination naming.

**What it looked like before**

The destination was called Revisions.

**What it looks like now**

user-facing primary destination is Review in both workspace and Profile navigation. Stable /revisions URLs remain compatible with existing links.

Status: Completed.

**Any additional testing needed**

None.

## Item 19

**Description**

Make Library discoverable.

**What it looked like before**

Users had to discover it through Profile.

**What it looks like now**

Open Library is directly available from learning surfaces, removing reliance on discovering Profile. Saved resources remain openable.

Status: Completed.

**Any additional testing needed**

None.

## Item 20

**Description**

Useful Learn empty states.

**What it looked like before**

Empty states offered limited onward guidance.

**What it looks like now**

case-empty/unavailable states offer Review a report, focus Search resources, and Open Library.

Status: Completed.

**Any additional testing needed**

None.

## Item 21

**Description**

First-use reporting guidance.

**What it looked like before**

The workflow sequence was implicit.

**What it looks like now**

compact dismissible input → review → resolve → apply guidance emphasizes image confirmation and final wording. Dismissal survives internal navigation in RAM without storing report data.

Status: Completed.

**Any additional testing needed**

First-time usability observation.

## Item 22

**Description**

Informative long processing.

**What it looked like before**

Long requests retained generic processing feedback.

**What it looks like now**

after 30 seconds the active review status explains unusually long processing, without fabricated percentages. Actual failure remains distinct and Review permits retry; Clear invalidates the pending response.

Status: Completed.

**Any additional testing needed**

Long-running and failed provider requests.

## Item 23

**Description**

Subordinate usefulness feedback.

**What it looked like before**

Feedback occupied substantial space beside suggestions.

**What it looks like now**

rating controls follow the clinical explanation rather than taking a wide dedicated column; transparent default styling and retained selected/focus state keep them subordinate. Tracking is retained.

Status: Completed.

**Any additional testing needed**

Production feedback tracking verification.

## Item 24

**Description**

Comfortable Becqi reading mode.

**What it looked like before**

Expansion mainly provided additional height.

**What it looks like now**

optional reading view widens Becqi up to 850px with comfortable line height; Return to split view/Escape restores context. The existing compact composer remains the initial state. This is a nonmodal workspace panel.

Status: Completed.

**Any additional testing needed**

Extended teaching sessions.

## Item 25

**Description**

Answer reuse and conversation navigation.

**What it looked like before**

Answers lacked individual copying and return-to-latest controls.

**What it looks like now**

individual nonstreaming answers can be copied with confirmation/failure feedback; Return to latest appears when transcript scrolling leaves the bottom. Ongoing answers respect the user's reading position.

Status: Completed.

**Any additional testing needed**

Long transcripts and denied clipboard access.

## Item 26

**Description**

Consistent learning terminology.

**What it looked like before**

Open labels mixed expansion and navigation.

**What it looks like now**

Show details expands inline; Open topic uses the internal teaching route; Open article launches an external reference with external-link icon. Legacy Becqi sources now follow the same wording.

Status: Completed.

**Any additional testing needed**

None.

## Item 27

**Description**

Consistent Saved behavior.

**What it looked like before**

Saved controls represented different actions.

**What it looks like now**

Saved consistently represents status outside Library; removal is an explicit Remove action inside Library. Opening resources stays independent from saving.

Status: Completed.

**Any additional testing needed**

Save rollback and cross-navigation removal synchronization.

## Item 28

**Description**

Stronger metadata contrast.

**What it looked like before**

Important metadata used faint colors.

**What it looks like now**

key category, explanatory labels, years, and rating metadata use the supported themes' stronger muted color instead of faint. Hierarchy is retained without making metadata primary text.

Status: Completed.

**Any additional testing needed**

Visual checks across all supported themes.

## Item 29

**Description**

Larger interactive targets.

**What it looked like before**

Several frequently used controls had small hit areas.

**What it looks like now**

common controls have 36–40px desktop hit areas and 44px coarse-pointer targets; icons remain restrained. Reading links and feedback controls receive additional clickable padding.

Status: Completed.

**Any additional testing needed**

Physical touch devices.

## Item 30

**Description**

Programmatic navigation selection.

**What it looked like before**

Selection relied on visual styling.

**What it looks like now**

active Review/Learn navigation exposes aria-current=page alongside the existing blue selection.

Status: Completed.

**Any additional testing needed**

None.

## Item 31

**Description**

Meaningful headings and regions.

**What it looked like before**

Visual card titles lacked consistent heading semantics.

**What it looks like now**

visible section titles are semantic headings and name their corresponding regions, while retaining the current visual card styling.

Status: Completed.

**Any additional testing needed**

Screen-reader heading and region traversal.

## Item 32

**Description**

Escape dismisses menus.

**What it looked like before**

Popover dismissal and focus restoration were inconsistent.

**What it looks like now**

Escape closes settings/account popovers and restores trigger focus; opening either closes the other. Resolver dialogs already support Escape.

Status: Completed.

**Any additional testing needed**

None.

## Item 33

**Description**

Clarify quick settings.

**What it looked like before**

Preferences included an unrelated Clear report action.

**What it looks like now**

quick controls explicitly update saved preferences and link to All settings; Clear report is confined to the report editor. Existing Profile Settings organization remains intact.

Status: Completed.

**Any additional testing needed**

None.

## Item 34

**Description**

Scannable saved articles.

**What it looked like before**

Long summaries dominated cards.

**What it looks like now**

saved article source/title/year lead each card; long summaries are concise initially and can expand without losing their full text.

Status: Completed.

**Any additional testing needed**

None.

## Item 35

**Description**

Library retrieval tools.

**What it looked like before**

Collections lacked search.

**What it looks like now**

one lightweight client search covers saved titles, topic descriptions, article summaries, sources, journals, and years. Existing Topics/Articles organization is retained; removal failures restore the card and show an error.

Status: Completed.

**Any additional testing needed**

Large collections and failed removal requests.

## Item 36

**Description**

Simpler educational layouts.

**What it looked like before**

Nested boxes and action columns compressed teaching content.

**What it looks like now**

teaching details and associations use typography/spacing and separators instead of inset boxes. Topic actions sit beneath the teaching copy, preserving reading width; section cards and Board Pearl emphasis remain.

Status: Completed.

**Any additional testing needed**

Long populated topics with larger typography.

## Item 37

**Description**

Accurate demonstration CTA.

**What it looked like before**

Watch demo linked to the feature section.

**What it looks like now**

the CTA actually targets the feature section, so it is accurately renamed Explore features with a search icon. No video demonstration is fabricated.

Status: Completed.

**Any additional testing needed**

Signed-out landing-page check.

## Item 38

**Description**

Discoverable article previews.

**What it looked like before**

Abstract expansion relied on clicking the row.

**What it looks like now**

Preview abstract explicitly discloses excerpts, with expanded/control semantics. Removed the implicit clickable article wrapper and nested interactive role conflict; Open article/Save remain distinct.

Status: Completed.

**Any additional testing needed**

None.

## Item 39

**Description**

Explain Becqi capabilities.

**What it looked like before**

First-use wording was generic.

**What it looks like now**

the first opened empty conversation explains case awareness, teaching, and resource discovery. The established compact composer remains unchanged after onboarding.

Status: Completed.

**Any additional testing needed**

First-time usability observation.

## Item 40

**Description**

Selective framing reduction.

**What it looked like before**

Resources and teaching details used nested full borders.

**What it looks like now**

resource citations use a restrained side rule instead of full nested cards; teaching inset boxes were simplified in Item 36. Clinical resolution, suggestion, and outer workspace cards remain framed.

Status: Completed.

**Any additional testing needed**

Dense responses with multiple sources.

## Item 41

**Description**

Editorial consistency.

**What it looked like before**

Acronyms, singular counts, and saved descriptions were inconsistent.

**What it looks like now**

display technical acronyms correctly without changing report prose; singular edit counts are accurate. New Becqi saves use canonical imaging pearls/Board Pearl where available, rather than a generic description. Existing saved metadata is not bulk-rewritten.

Status: Completed.

**Any additional testing needed**

Historical generic descriptions remain until resaved.

## Item 42

**Description**

Public/application continuity.

**What it looked like before**

The public site offered limited authentic workflow presentation.

**What it looks like now**

added an actual local Review workspace capture using explicitly synthetic data, alongside the real input/review/resolve/apply/Undo sequence. Existing brand, hero, and features remain intact; no fabricated clinical metrics or demo claims.

Status: Completed.

**Any additional testing needed**

Signed-out desktop/mobile landing-page checks.

## Build status

- Final `npm run build`: passed after the last safety-boundary adjustment.
- TypeScript checks passed.
- UI/safety tests: 21/21 passed.
- Becqi tests: 39/39 passed.
- Impression tests: 7/7 passed.
- Learning-cache tests: 2/2 passed.
- Learn workspace checks passed.
- `git diff --check` passed.
- No remaining build warnings or failures were reported. The initial sandboxed build could not download the existing Google Fonts; the same normal build command succeeded with approved network access.
- These results describe the October 7 implementation session, not a fresh verification of future repository state.

## Browser checks already completed

- Synthetic unresolved Findings and Impression application guards.
- Blank/advisory/final wording resolution; Applied disable and exact Undo.
- Accurate report-state change/completion feedback.
- Profile round trip preserving report and review results; refresh clearing transient clinical content.
- Compact desktop at 1000px and mobile at 390px; mobile accessible names.
- Article search without a report or generated Learn topic.
- Opening an already-saved Becqi topic, answer-copy feedback, and expanded reading mode.
- Explicit abstract disclosure, settings Escape dismissal/focus restoration, and Library year search.

## Further testing checklist — highest priority first

### 1. Clinical/report integrity (Items 1, 2, 4, 15, 17)

- [ ] Test contradictory Findings with both positive and negative statements. Resolve must require final wording; advisory text must remain outside the report.
- [ ] Test possible/image-confirmation edits, conditional instructions, bracketed placeholders, unfamiliar advisory phrasing, and ordinary report-ready follow-up recommendations. Advisory detection is heuristic; document false negatives and false positives.
- [ ] Cancel the resolver with Cancel and Escape. Confirm report text is unchanged and focus returns sensibly.
- [ ] Change the report while analysis is running or before an old suggestion is applied. Stale responses must not overwrite current wording or imply the current report was analyzed.
- [ ] Apply several edits and an impression, then Undo sequentially. Compare exact text, punctuation, and line breaks before/after each operation.
- [ ] Navigate away and back before Undo; ensure manual typing invalidates inappropriate Undo history.
- [ ] Try repeated application. Applied controls must prevent duplicate changes.
- [ ] From collapsed Impression and expanded Becqi, verify Inspect impression reveals the proposal without applying it. Findings edits must never be applied implicitly by the Impression action.
- [ ] Confirm the last submitted report stays read-only and represents the most recent submission.

### 2. Privacy and session lifecycle (Items 3, 5)

- [ ] Round-trip through Profile, Library, Settings, Learn, and internal topic links. Verify draft, applicable results, context, and conversation behavior.
- [ ] Navigate during active review or Becqi streaming; verify interruption feedback and safe retry without phantom completion.
- [ ] Refresh/close the tab: clinical drafts and chat should clear. Check that no new durable clinical report/transcript storage was introduced.
- [ ] Sign out and switch accounts: prior user's RAM content must not appear for another user.
- [ ] Discuss multiple synthetic cases and modify report versions. Verify current labels and historical transcript dividers identify the correct context.

### 3. Failure and asynchronous behavior (Items 8, 14, 22, 25, 27, 35)

- [ ] Simulate slow review beyond 30 seconds, provider failure, interrupted requests, and successful retry. Status must remain truthful and must not invent progress percentages.
- [ ] Replace a Learn query quickly; only the current query's results should appear. Verify search error/retry and clearing behavior.
- [ ] Deny clipboard read/write access. Paste/Copy must report failure safely and must not overwrite an existing report.
- [ ] Attempt Paste, then type/change mode before clipboard access resolves. Late clipboard data must not replace newer work.
- [ ] Test save failure/rollback and removal failure using disposable test resources. Return to Learn/Becqi/Library and verify Saved status synchronization.

### 4. Becqi and learning continuity (Items 6, 9, 13, 24–27, 38–40)

- [ ] Stream long answers containing headings, lists, block quotations, emphasis, safe links, code, and wide tables. Check narrow-panel adaptation and escaping of raw HTML/unsafe URLs.
- [ ] Open unsaved and already-saved topics; save, read, navigate away, and revisit from Library.
- [ ] Expand/restore Becqi reading view; verify comfortable line length, composer visibility, keyboard behavior, and preserved conversation.
- [ ] Scroll away from the bottom during streaming. Reading position should remain stable; Return to latest should work.
- [ ] Copy complete and stopped answers; verify exact content and feedback.
- [ ] Test resource-dense responses, explicit abstract previews, and first-use capability guidance.

### 5. Responsive design, typography, themes, and accessibility (Items 7, 10–12, 16, 21, 23, 28–32, 36)

- [ ] Test wide three-column desktop, compact desktop, small phone, tablet, and landscape layouts, including real mobile keyboards.
- [ ] Test all four font families and Small/Default/Large preferences. Check long titles, action wrapping, overflow, and minimum readable sizes.
- [ ] Review Light, Refined Blue, Monochromatic, and Warm themes for metadata contrast and selected/focus states.
- [ ] Use a physical coarse-pointer device to check 44px targets and frequently used controls.
- [ ] Traverse headings/regions and navigation with a screen reader. Confirm home/account names, current navigation selection, table reading order, and resolver focus handling.
- [ ] Test Tab/Shift+Tab/Escape across account/settings menus and clinical resolution dialogs.
- [ ] Review collapsed edit-title quality across varied generated explanations.
- [ ] Observe first-time use of reporting guidance and Becqi onboarding; check dismissal and learning empty-state actions.

### 6. Library and public-site polish (Items 34, 35, 37, 41, 42)

- [ ] Test large Library collections and queries by title, topic, source, journal, description, and year. Expand/collapse long summaries.
- [ ] Verify technical acronym capitalization, singular/plural counts, and meaningful descriptions on new saves. Historical generic descriptions were retained until resaved.
- [ ] Inspect the public landing while signed out on desktop/mobile. Verify Explore features destination, authentic synthetic workspace image, layout, alt text, and public/application continuity.

## Remaining audit items

No eligible implementation items remain from this pass. Item 43 — longitudinal Profile / Reporting Insights — is the next uncompleted item and remains explicitly Deferred. No fake metrics, placeholder dashboards, or speculative longitudinal UI were implemented.

## Quota status

Historical final check from October 7, 2026:

- Weekly remaining: 86%.
- 5-hour remaining: 11%.
- Work stopped after completing Item 42 and final validation; the below-15% threshold was reached.

These are historical account quota values, not current available quota or context-memory estimates.

## Workspace notes

The work was left as local changes; no deployment or pull request was reported. Pre-existing latency artifacts were retained. `next-env.d.ts` is generated by Next.js and was normalized by the production build. Reinspect current Git status before continuing, as the repository may change after this report.

## Workspace capture

The image below uses explicitly synthetic test data.

![Becquerel synthetic Review workspace](../public/brand/becquerel-workflow.jpg)

## Test results to fill in during the next session

| Date | Item/test | Environment | Result | Evidence or reproduction steps | Fix/retest needed |
| --- | --- | --- | --- | --- | --- |
| | | | Not run | | |

## October 8 follow-up — compact Second Look feedback

The user found that Useful / Not useful made each suggestion too tall. Feedback now uses compact thumb icons directly beneath priority in the same right-hand grid column, eliminating the separate full-width feedback row. Tooltips, accessible names, selected states, and tracking remain. Coarse-pointer targets remain 44px.

Further testing: confirm narrow desktop/mobile layout, keyboard focus, rating selection, and previously rated items.

Follow-up validation: TypeScript passed; 21/21 UI tests passed; production build passed with existing Google Fonts network access; synthetic shoulder review visually verified.

![Compact Second Look feedback](screenshots/second-look-compact-feedback.jpg)

## October 8 follow-up — Impression Only navigation

Learn navigation now requires both Full Review mode and the saved Learn-enabled preference. Impression Only hides Learn immediately; returning to Full Review restores it if enabled. Profile navigation and direct Learn URLs follow the same mode rule. Restored workspace state cannot leave the app on a hidden Learn destination. The underlying Learn preference is preserved.

Mode-navigation validation: TypeScript, 22/22 UI tests, production build, and whitespace checks passed. Browser verified Learn disappears on Impression Only and returns on Full Review.

![Impression Only hides Learn](screenshots/impression-only-navigation.jpg)
