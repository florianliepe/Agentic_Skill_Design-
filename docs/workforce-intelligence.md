# Workforce intelligence · release 1

## Zielmodus

Help strategy consultants and HR business partners compare aggregate role profiles, justify capability priorities and challenge a proposed future state. Keep operational staffing, individual scoring, voice capture and automated HR decisions out of this release.

1. Open **Explore an example → Workforce intelligence**. Roles combines profiles and evolution. Skills & trends groups the heatmap, team capabilities and emerging skills. Resources groups the catalogue, knowledge and imports. Review and Overview remain directly accessible. Existing section hashes still work.
2. Select a reference group. Its targets and weights define demand. Compare the same role across locations first. Change Compare role to another role or All to explore alternatives. Selecting a new reference clears manual criteria.
3. In Strategic fit, select a demo objective or enter a client objective. Select the relevant capability and explicitly set targets and weights. The objective text does not infer a skill mapping. Keep the same reference for comparisons.
4. Choose 12, 24 or 60 months and an assumed improvement of zero, one or two levels. Compare baseline and scenario against the same criteria. Export separate snapshots for different assumptions. A scenario is a sensitivity test, not a statistical forecast.
5. Export the entire filtered comparison as HTML or CSV. Include coverage and document limitations before presenting results.

## Intake contract

CSV and Markdown templates are in Intake. The Markdown importer reads the first template table. Narrative text is not analysed. Use one consistent skill name per capability and the same ordinal scale across groups. Group identity is Role + Area + Location + Cohort. FTE is the repeated total per group. Do not mix totals with their constituent cohorts. Use anonymised, non-overlapping aggregate groups only. Cohorts filter context and never influence the fit formula.

The demo reuses the fictional product matrix with invented locations, cohorts and FTE. Import replaces that dataset only after validation and confirmation. No imports are written to shared cases, sent to agents or retained after reload. Export the Markdown intake to reuse it. Keep scenario assumptions separately in the report.

Fit measures the percentage of known requirement weight meeting the threshold. Coverage measures known weight divided by selected target weight. Missing evidence is excluded and displayed separately. Unmapped skills outside the target do not contribute. The top weighted gap counts groups below target multiplied by criterion weight. Group counts do not estimate individual training needs.

## Verification

Run the standard build with NEXT_PUBLIC_SBO_ENABLED=true and the node test suite. With Chrome and the same local playwright-core installation as scripts/reliability-e2e.mjs, run node scripts/workforce-e2e.mjs locally or append --published to check Pages. Only the synthetic example is used.
