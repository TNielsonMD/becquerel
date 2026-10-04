# Live ingestion status

Date: 2026-10-02

The public RG TEAM index was inspected and currently lists 15 source categories: Breast Imaging, Cardiac, Emergency, Gastrointestinal, Genitourinary, Gynecologic, Interventional and Vascular, Multisystem, Musculoskeletal, Neuroradiology, Nuclear Medicine, Pediatrics, Thoracic, Trauma, and Ultrasound.

The repository discovery client stopped after RSNA returned HTTP 403. In accordance with the access boundary, it did not retry with browser impersonation, credentials, authenticated sessions, proxying, or anti-bot bypass. Therefore the limited 5–10 article enrichment sample, full ingestion, clinical quality sample, and live retrieval evaluation were not run. The remote catalog remains empty rather than containing unvalidated or manually fabricated records.

Run `npm run radiographics:ingest -- --limit=10` when RSNA permits the normal public metadata client. Review `tests/results/radiographics/sample-10.md` and run `npm run radiographics:report` before starting the unrestricted ingestion.
