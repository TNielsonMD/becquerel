# Becqi resources, chat lifecycle, and streaming completion

Historical report: the subsequent [five UX fixes](becqi-five-ux-fixes.md) supersede reset-on-navigation/background behavior, the five-resource cap, typography, and Thinking animation below. Chat now lasts through the working session and clears on reload/fresh app session or manual Clear.

Becqi now searches existing Becquerel metadata before returning resource cards. Refreshing, leaving Revisions, hiding the browser tab, or leaving the page starts a fresh minimized chat with empty model history. Intentional Library saves remain separate and persistent. This report supersedes the earlier UI report's chat-retention and default-layout descriptions.

## Internal discovery

`lib/resources/search.ts` provides the neutral `searchBecquerelResources` boundary. It reads existing RadioGraphics concepts, synonyms, article relationships, existing Learn topics (including repository seed topics), and verified Radiopaedia mappings. It neither invokes Learn generation nor performs external web search, embeddings, ingestion, or full-text retrieval.

Clinical text is matched locally against the canonical catalog. Only catalog concept IDs are sent to the article query; report/question/transcript text is not written to Supabase, logs, or retrieval caches. The public metadata catalog is cached for five minutes, with a short retry window after partial outages. Case concepts outrank explicit question matches; broad aliases and weak article relationships are excluded. Study metadata only breaks ties between already-qualified clinical matches. Results are deduplicated and capped at five, with type filters for explicit RadioGraphics, Radiopaedia, and Learn requests.

Resource intent uses deterministic language matching and avoids treating “source of bleeding” as a reading request. Resource discovery replies are composed directly from retrieved metadata rather than passed to GPT, preventing invented catalog citations and avoiding another model call. Normal clinical conversation retains the existing model and context flow. Missing matches receive a clear “no strong matching resource” response. Lookup failure asks the user to retry.

Cards show only stored title, journal, year, DOI/PMID, mapped URL, and matched concepts when available. Public links pass the existing safe-link check. RadioGraphics saves send only the catalog ID to the existing saved-article API, which verifies the ID and upserts the existing unique user/source key. Learn saves use the existing saved-topic API. Already-saved items show Saved. Radiopaedia is open-only. No answer, summary, case, or transcript is saved. No database migration is required.

## Interaction and lifecycle

Becqi starts as a compact composer and opens on submission. Minimize preserves the current in-memory conversation and generation; Focus and Restore preserve the chosen desktop divider split. With Becqi minimized, desktop Impression defaults to 53% of the available column, including Impression Only mode.

Thinking has a subtle shimmer with a static reduced-motion fallback. Provider output is received at full speed; a separate UI queue reveals phrase chunks every 30 ms and accelerates for a backlog. Stop aborts an active provider and keeps received text, or flushes all buffered text if the provider has already finished. Unmount disposes both generation and reveal work.

Transcript persistence and rehydration were removed. An obsolete per-user sessionStorage transcript key is deleted on mount/clear. View departure unmounts the chat; visibility/pagehide events also reset it. Returning creates a new session, clears resource cards, and submits no previous hidden conversation turns. Current case context remains available. Manual Clear resets the chat without modifying the report or Library.

## Verification

- 197 node tests passed: Becqi 36, Revisions UI 14, Second Look 71, Impression 7, RadioGraphics 28, developer database 19, developer console 8, Learn cache 2, and member analytics 12. Architecture/review, auth, Radiopaedia, and Learn-workspace script checks also passed.
- TypeScript and production build passed after the final ranking change. Whitespace checks passed.
- Read-only live catalog QA used 1,102 articles, 10,771 concepts, eight database Learn topics, and 50 verified Radiopaedia mappings. Synthetic scrotal lookup returned four relevant resources, including *Absent, Abnormal, or Reduced Flow in the Testis: Thinking Beyond Torsion*. Pancreatic cyst/IPMN lookup ranked *Pancreatic Cystic Lesions and Malignancy: Assessment, Guidelines, and the Field Defect* first. An intentionally absent concept returned no results. Observed lookup times were about 1.53 seconds cold, 330 ms warm, and 66 ms for no match.
- Browser QA exercised the actual components in an isolated harness populated with those retrieved catalog results. It verified structured cards, key-only saves, Saved state after refresh, empty transcript/cards after refresh and Revisions/Learn navigation, empty submitted history after resets, manual Clear, minimize during generation, Focus/Restore, and complete-buffer Stop. The harness Library persists independently of chat.
- Desktop measurements confirmed 481 px Impression in a 908 px column while minimized, a 48 px compact composer, and restoration of a custom 284 px split. Mobile at 390×844 had no horizontal overflow; submission, resource cards, minimize, focus, and restore worked. Physical-device keyboard behavior was not tested.

Production authentication was unavailable in the QA browser, so a signed-in production Library save was not performed. Server tests verify catalog-ID validation and duplicate upsert behavior. No production Library records were changed by QA. Screenshots below show synthetic UI interactions; resource metadata came from the live catalog. Clinical responses and Library storage in the UI harness were isolated substitutes.

The development server remains running at http://localhost:3000. The branch is for review; these changes have not been merged or deployed.

![Scrotal resources and Saved state](screenshots/becqi-resources/scrotal.jpg)
![Pancreatic resources](screenshots/becqi-resources/pancreatic.jpg)
![Mobile resource cards](screenshots/becqi-resources/mobile.jpg)
![Minimized Becqi in Impression Only mode](screenshots/becqi-resources/impression-only.jpg)
