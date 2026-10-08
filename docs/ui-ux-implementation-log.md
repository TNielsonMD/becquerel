# UI/UX implementation log

Started October 7, 2026. Items are processed in numerical priority order. Item 43 is explicitly deferred. Existing next-env.d.ts changes and untracked latency reports are unrelated.

## Item 1 — Completed
- Files: lib/ui/report-application.ts, components/ResolveReportDialog.tsx, components/BecquerelApp.tsx, components/EditsCard.tsx, components/ImpressionCard.tsx, app/globals.css, tests/ui/report-application.test.tsx.
- Decision: contradictions, image-confirmation/possible edits, and recognized advisory wording require explicit final wording in a native modal. Application checks exact source and rechecks the report snapshot. Impression application no longer applies Findings edits implicitly, and advisory impressions require resolution too. Clinical recommendations are not blanket-blocked.
- Validation: typecheck; safety-boundary regression tests for contradictory instructions, confirmed wording, missing source, deletion, and ordinary recommendation text. Existing application-label expectation updated for the intentional scoped action.
- Manual: verify synthetic resolver focus/cancel/confirm in authenticated app; broader clinical prose review remains recommended because heuristic detection cannot classify all possible language.

## Item 2 — Completed
- Files: lib/ui/review-state.ts, BecquerelApp, ReportEditor, RevisionsPane, SecondLookCard, EditsCard, ImpressionCard; safety/UI tests.
- Decision: visible states distinguish waiting, ready, reviewing, completed, changed, and failed. Manual source changes invalidate analysis and in-flight request generations. Empty cards only claim no issues for completed current analysis. Submitted baseline is refreshed on each review. Lazy learning is generation-scoped.
- Validation: typecheck; six-state regression tests; initial empty state verified visually.
- Manual: delayed/failing provider requests and changing source during an active request.

## Item 3 — Completed
- Files: WorkspaceMemory, lib/ui/transient-memory.ts, root layout, BecquerelApp, Header, BecqiPanel, RevisionsRightColumn, case-context hook.
- Decision: a root-layout client provider retains drafts/results/context/chat/panel presentation in tab-local RAM across internal routes. No browser storage, database, or report history is introduced. Refresh/closing the tab clears it; user change/sign-out clears the scope. Navigation interrupts streaming turns and requires interrupted report analysis to be rerun. Explicit topic links take precedence over cached learning content.
- Validation: memory isolation/clearing regression test; typecheck. Profile Library / Return to app round trip preserved synthetic report and review results.
- Manual: browser refresh should clear clinical content; sign-out/user-switch behavior.

## Item 4 — Completed
- Files: BecquerelApp, ReportEditor, RevisionsPane, EditsCard, ImpressionCard, globals.css.
- Decision: exact before/after changes are held in RAM for sequential Undo; manual changes clear undo to prevent overwriting user text. Successful applications display the affected operation and an editor accent. Applied controls disable repeat application. Undo restores applicability; application history survives internal navigation.
- Validation: typecheck and existing safety/UI checks. Synthetic resolution, Applied disable, and exact Undo round trip verified in authenticated browser.
- Manual: repeated application, multiple sequential edits, and undo after navigation.

## Item 5 — Completed
- Files: BecqiPanel, globals.css; Item 3 retains active context identity.
- Decision: current context and transcript transitions show a session-local Case number and report version. Existing per-turn snapshots are used, without adding clinical content or UUIDs to the visible labels. General conversation is explicitly distinguished.
- Validation: typecheck; existing case-context/Becqi tests in final validation.
- Manual: multi-case conversation and source-version transitions.

## Item 6 — Completed
- Files: BecqiMarkdown, globals.css, UI rendering tests.
- Decision: semantic Markdown tables adapt to stacked labeled cells in narrow panels; quotations, headings, lists, emphasis, safe links, and escaped code remain readable without rendering raw HTML.
- Validation: UI tests (21 passing), including table/quote/HTML escaping regression coverage.
- Manual: unusually wide streamed tables and screen-reader reading order.

## Item 7 — Completed
- Files: BecquerelApp, ReportEditor, RevisionsPane, RevisionsRightColumn, globals.css.
- Decision: compact desktops keep a sticky bounded report beside stacked results; phones bound the report editor and expose sticky section links. Wide three-column layout is preserved.
- Validation: typecheck and responsive browser checks below.
- Manual: real mobile keyboard and landscape devices.

## Item 8 — Completed
- Files: LearnPane.
- Decision: existing authorized article search runs without a case or generated topics. Results precede case-empty states; stale query responses are discarded. Failures are visible with retry guidance, and search can be cleared.
- Validation: typecheck, UI tests, authenticated search without generated Learn content.
- Manual: provider outage and rapid query replacement.

## Item 9 — Completed
- Files: BecqiPanel.
- Decision: both typed learning resources and legacy topic cards link directly to the existing internal topic route, independently of Save/Saved. Article cards use Open article. Links use client navigation, preserving the working report.
- Validation: typecheck, existing resource-save and Becqi tests; existing Library topic route verified available.
- Manual: open a topic from a live Becqi response before and after saving it.

## Item 10 — Completed
- Files: ReviewModeControl, globals.css.
- Decision: 36–38px minimum targets, 12–13px scaled labels, retained blue selected state and aria-pressed. Descriptions explain scope and existing mode-switch clearing behavior; header wraps rather than shrinking labels.
- Validation: typecheck, UI tests; mobile/desktop visual check.
- Manual: keyboard and touch use with largest typography preference.

## Item 11 — Completed
- Files: globals.css.
- Decision: shared supporting/metadata tokens plus scoped 12px metadata/control and 13–14px teaching-content floors. Larger preferences still scale; headings and primary clinical hierarchy are retained. Administrative database layouts are outside this reporting audit.
- Validation: responsive screenshots; typecheck/UI tests.
- Manual: all font families, largest preference, and long translated labels.

## Item 12 — Completed
- Files: Header.
- Decision: brand home link and account menu have persistent explicit accessible names when mobile CSS hides their visible text. Settings already has an explicit name; Review/Learn retain visible text.
- Validation: authenticated mobile accessibility tree.
- Manual: screen-reader navigation on a physical phone.

## Item 13 — Completed
- Files: LearnPane, BecqiPanel, ProfileLibrary, BecquerelApp, globals.css.
- Decision: direct Library access from Learn/Becqi, separate topic reading from inline details, consistent topic/article opening. Internal topic query changes update the learning view even when the workspace component remains mounted. Existing saved collection routes complete revisit navigation.
- Validation: typecheck; browser Learn-to-Library navigation and topic loading.
- Manual: save/open/revisit with multiple Becqi topic recommendations.

## Item 14 — Completed
- Files: ReportEditor, globals.css.
- Decision: Review always remains the primary action; Reviewing reflects its active state. Paste and Clear are separate secondary utilities. Paste cannot overwrite nonempty text, and existing asynchronous clipboard guards remain intact.
- Validation: UI tests/typecheck; manual empty/ready/complete/apply states.
- Manual: clipboard permission refusal on supported browsers.

## Item 15 — Completed
- Files: ReportEditor, BecquerelApp, globals.css.
- Decision: Working report accurately labels the editable document. A bounded read-only disclosure exposes the latest submitted baseline without durable storage or complex history.
- Validation: typecheck, UI static rendering; manual before/after application comparison.
- Manual: None beyond clinical workflow validation noted for Item 1.

## Item 16 — Completed
- Files: EditsCard.
- Decision: collapsed edits lead with their existing explanatory issue sentence, bounded to 120 characters; source/category/severity are supporting metadata. No new clinical inference or model generation is introduced.
- Validation: UI tests/typecheck; synthetic contradiction disclosure.
- Manual: diverse production edit explanations for title quality.

## Item 17 — Completed
- Files: ImpressionCard, UI tests.
- Decision: collapsed/focused layouts expose Inspect impression, which reveals the proposal without applying it. Apply impression becomes available only after content is visible; advisory resolution remains required.
- Validation: collapsed presentation regression test; typecheck.
- Manual: keyboard inspection and application in focused Becqi mode.

## Item 18 — Completed
- Files: Header.
- Decision: user-facing primary destination is Review in both workspace and Profile navigation. Stable /revisions URLs remain compatible with existing links.
- Validation: source label search and authenticated navigation.
- Manual: None.

## Item 19 — Completed (shared implementation with Item 13)
- Files: LearnPane, BecqiPanel.
- Decision: Open Library is directly available from learning surfaces, removing reliance on discovering Profile. Saved resources remain openable.
- Validation: navigation destination verified.
- Manual: None.

## Item 20 — Completed
- Files: LearnPane, BecquerelApp, globals.css.
- Decision: case-empty/unavailable states offer Review a report, focus Search resources, and Open Library.
- Validation: typecheck and authenticated empty-state actions.
- Manual: None.

## Item 21 — Completed
- Files: ReportEditor, BecquerelApp, globals.css.
- Decision: compact dismissible input → review → resolve → apply guidance emphasizes image confirmation and final wording. Dismissal survives internal navigation in RAM without storing report data.
- Validation: typecheck and browser guidance dismissal.
- Manual: first-time usability observation.

## Item 22 — Completed
- Files: ReportEditor; Item 2 supplies failure/interruption states.
- Decision: after 30 seconds the active review status explains unusually long processing, without fabricated percentages. Actual failure remains distinct and Review permits retry; Clear invalidates the pending response.
- Validation: typecheck; timer cleanup on completion/change is explicit.
- Manual: delayed provider response beyond 30 seconds and provider failure/retry.

## Item 23 — Completed
- Files: globals.css.
- Decision: rating controls follow the clinical explanation rather than taking a wide dedicated column; transparent default styling and retained selected/focus state keep them subordinate. Tracking is retained.
- Validation: responsive visual check and existing feedback rendering tests.
- Manual: rating tracking in production remains best-effort existing behavior.

## Item 24 — Completed
- Files: RevisionsRightColumn, BecqiPanel, globals.css.
- Decision: optional reading view widens Becqi up to 850px with comfortable line height; Return to split view/Escape restores context. The existing compact composer remains the initial state. This is a nonmodal workspace panel.
- Validation: typecheck and desktop/mobile focus/restore browser checks.
- Manual: extended teaching session with long answers.

## Item 25 — Completed
- Files: BecqiPanel, globals.css; existing safe clipboard helper.
- Decision: individual nonstreaming answers can be copied with confirmation/failure feedback; Return to latest appears when transcript scrolling leaves the bottom. Ongoing answers respect the user's reading position.
- Validation: typecheck and existing clipboard/streaming tests.
- Manual: long transcript, denied clipboard, and copying a stopped answer.

## Item 26 — Completed
- Files: LearnPane, BecqiPanel, ProfileLibrary (shared with Items 9/13).
- Decision: Show details expands inline; Open topic uses the internal teaching route; Open article launches an external reference with external-link icon. Legacy Becqi sources now follow the same wording.
- Validation: label inspection and typecheck.
- Manual: None.

## Item 27 — Completed
- Files: LearnPane, ProfileLibrary; BecqiPanel already uses disabled Saved.
- Decision: Saved consistently represents status outside Library; removal is an explicit Remove action inside Library. Opening resources stays independent from saving.
- Validation: typecheck and browser label checks.
- Manual: save failure/rollback and removal followed by returning to Learn.

## Item 28 — Completed
- Files: globals.css.
- Decision: key category, explanatory labels, years, and rating metadata use the supported themes' stronger muted color instead of faint. Hierarchy is retained without making metadata primary text.
- Validation: token comparison across Light, Refined Blue, Monochromatic, Warm; responsive browser inspection.
- Manual: visual regression across all themes recommended.

## Item 29 — Completed
- Files: globals.css.
- Decision: common controls have 36–40px desktop hit areas and 44px coarse-pointer targets; icons remain restrained. Reading links and feedback controls receive additional clickable padding.
- Validation: mobile/desktop visual check and typecheck.
- Manual: physical touch device with coarse-pointer media query.

## Item 30 — Completed
- Files: Header.
- Decision: active Review/Learn navigation exposes aria-current=page alongside the existing blue selection.
- Validation: DOM accessibility tree.
- Manual: None.

## Item 31 — Completed
- Files: ReportEditor, SecondLookCard, EditsCard, ImpressionCard, BecqiPanel, globals.css.
- Decision: visible section titles are semantic headings and name their corresponding regions, while retaining the current visual card styling.
- Validation: typecheck and static UI tests/accessibility tree.
- Manual: screen-reader heading/region traversal.

## Item 32 — Completed
- Files: Header.
- Decision: Escape closes settings/account popovers and restores trigger focus; opening either closes the other. Resolver dialogs already support Escape.
- Validation: browser keyboard check; typecheck.
- Manual: None.

## Item 33 — Completed
- Files: Header, BecquerelApp.
- Decision: quick controls explicitly update saved preferences and link to All settings; Clear report is confined to the report editor. Existing Profile Settings organization remains intact.
- Validation: typecheck and browser menu inspection.
- Manual: None.

## Item 34 — Completed
- Files: ProfileLibrary.
- Decision: saved article source/title/year lead each card; long summaries are concise initially and can expand without losing their full text.
- Validation: typecheck and Library browser view.
- Manual: None.

## Item 35 — Completed
- Files: ProfileLibrary, globals.css.
- Decision: one lightweight client search covers saved titles, topic descriptions, article summaries, sources, journals, and years. Existing Topics/Articles organization is retained; removal failures restore the card and show an error.
- Validation: typecheck and browser query/clear check.
- Manual: larger saved collections and network removal failure.

## Item 36 — Completed
- Files: globals.css.
- Decision: teaching details and associations use typography/spacing and separators instead of inset boxes. Topic actions sit beneath the teaching copy, preserving reading width; section cards and Board Pearl emphasis remain.
- Validation: responsive visual inspection and typecheck.
- Manual: long populated topics across all font preferences.

## Item 37 — Completed
- Files: app/page.tsx.
- Decision: the CTA actually targets the feature section, so it is accurately renamed Explore features with a search icon. No video demonstration is fabricated.
- Validation: source destination verification; production build/static rendering.
- Manual: signed-out landing view.

## Item 38 — Completed
- Files: LearnPane.
- Decision: Preview abstract explicitly discloses excerpts, with expanded/control semantics. Removed the implicit clickable article wrapper and nested interactive role conflict; Open article/Save remain distinct.
- Validation: typecheck and live search-result disclosure.
- Manual: None.

## Item 39 — Completed
- Files: BecqiPanel.
- Decision: the first opened empty conversation explains case awareness, teaching, and resource discovery. The established compact composer remains unchanged after onboarding.
- Validation: browser empty conversation view.
- Manual: first-time usability observation.

## Item 40 — Completed
- Files: globals.css (also shared with Item 36).
- Decision: resource citations use a restrained side rule instead of full nested cards; teaching inset boxes were simplified in Item 36. Clinical resolution, suggestion, and outer workspace cards remain framed.
- Validation: visual inspection/typecheck.
- Manual: dense response with multiple sources.

## Item 41 — Completed
- Files: lib/ui/editorial.ts, LearnPane, BecqiPanel, ProfileLibrary, EditsCard, learn service, saved-topic API.
- Decision: display technical acronyms correctly without changing report prose; singular edit counts are accurate. New Becqi saves use canonical imaging pearls/Board Pearl where available, rather than a generic description. Existing saved metadata is not bulk-rewritten.
- Validation: typecheck, learn-cache/Becqi regression suites.
- Manual: existing historical generic saved descriptions remain until resaved.

## Item 42 — Completed
- Files: app/page.tsx, globals.css, public/brand/becquerel-workflow.jpg.
- Decision: added an actual local Review workspace capture using explicitly synthetic data, alongside the real input/review/resolve/apply/Undo sequence. Existing brand, hero, and features remain intact; no fabricated clinical metrics or demo claims.
- Validation: capture from authenticated local app; production build and screenshot artifact verification.
- Manual: signed-out desktop/mobile landing visual check recommended.

## Item 43 — Deferred (explicit user instruction)
- No longitudinal reporting insights, speculative metrics, or dashboards were implemented.

## Final validation
- Normal production command: `npm run build`. Initial sandboxed attempt could not fetch the existing Google Fonts; the same command with approved network access succeeded. No build warnings or compile failures remain.
- Automated: TypeScript; UI/safety tests 21/21; Becqi tests 39/39; Impression tests 7/7; learning-cache tests 2/2; Learn workspace checks; git diff whitespace check.
- Browser: synthetic unresolved Findings and Impression guards, blank/advisory/final wording resolution, Applied disable, exact Undo, report-state change/completion, Profile round trip, RAM clearing on refresh, 1000px compact desktop and 390px mobile layout, mobile accessible names, standalone article search, already-saved Becqi topic opening, answer copy, expanded reading mode, explicit abstract disclosure, Escape/focus restoration, Library year search.
- Preview remains available at http://localhost:3000/revisions. The user account's real Library collection was not modified during final validation.
- Remaining manual coverage: physical touch/screen-reader devices, font/theme combinations, delayed/failed provider and clipboard permissions, long/multiple-case transcripts, broad advisory-language review, and signed-out public landing. Existing historical generic saved descriptions are retained; new saves use richer canonical metadata.
- Item 43 remains explicitly deferred. No eligible audit items remain to start.
- Pre-existing latency artifacts retained. next-env.d.ts is generated by Next.js and was normalized by the production build.

- Final safety review broadened conservative advisory detection to imperative resolution wording, image-conditioned instructions, and bracketed placeholders. Ordinary follow-up recommendations remain test-covered; uncertain prose may intentionally require resolution rather than automatic application.

- Final production build passed after the last safety-boundary adjustment; UI tests remain 21/21 and whitespace check passes.
- Actual final quota check: weekly remaining 86%; 5-hour remaining 11%. Work stopped after completing Item 42 and final validation; no additional item was started after the below-15% threshold.
