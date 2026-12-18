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

## Release 2 · Zielmodus

Use the synthetic role comparison to select **Plan tasks**. Check task hours, AI suitability, required skill levels and human review before opening **Scenario planning**. Compare the same role and location under four conditions. Explain how each change affects net work, uncovered hours, FTE and monthly incremental spend. Inspect residual gaps before proposing any action. Export the HTML or CSV snapshot for the workshop.

- Today uses the base workload. Growth applies the cumulative change entered for the selected horizon. Changing the horizon alone does not compound demand.
- AI redesign subtracts adopted units × time saved per unit and adds validation minutes on adopted units. The last approval stays local and human. Review can outweigh the gross reduction.
- Cross-staffing starts from the redesigned workload. The algorithm prioritises tasks with fewer eligible sites, then uses task order and donor order. Donors are other sites with the same role. Each site's spare hours are an explicit assumption consumed once per run. Separate home-site simulations must not be added together.
- The model uses the group's current skill level and the task minimum, independent of Strategic fit assumptions. Unknown ratings cannot supply hours. Residual FTE = uncovered hours / productive hours per FTE. Existing payroll is excluded. External cover is a cost estimate, not proof of available supply.
- Only demo groups have task inputs. Changes remain local until reload or dataset replacement. CSV repeats scenario totals per task. Aggregate task-specific columns only.

## Release 3 · Zielmodus

Support an HR business partner and strategy consultant in selecting a response to a workforce gap. Compare five standalone responses and a user-defined mix under identical demand and risk assumptions. Show cost over 12, 24 or 60 months, implementation delay, strategic fit and residual hours. Retain the source scenario. Require review of interview inputs. Keep production employee records and audio out of the demo.

### Workshop sequence

1. Open a role and location via Plan tasks. Choose a task before opening Guided intake. Capture FTE, productive hours, cumulative growth, adoption, units and minutes. Enter evidence and open questions without employee details. Review old and proposed values. Confirm, then download the Markdown record before changing scope.
2. Select a starting scenario, then open Workforce options. The default is Demand growth. The options model applies a separate illustrative 8% capacity risk from month one. Set risk to zero to match the original scenario directly.
3. Select each measure name to adjust its budget, lead time and ratings. Use the checkboxes to construct a mix. Compare both cost and the remaining work before external cover. Export HTML or CSV. Revisit assumptions with the business owner before making a decision.

### Calculation and limitations

Treat each scenario as a constant monthly run rate throughout the horizon. This is a sensitivity test. There is no ramp, discounting or statistical forecast. Setup is incurred immediately. Benefits and recurring costs begin after each option's lead time. Until the last selected launch, external cover counts as bridging. After that it counts as residual cover. Existing payroll is excluded. No capacity benefit applies within the horizon when launch is later. Monthly rates and setup budgets must be adjusted independently of FTE.

Build deploys newly qualified people from a separate internal pool. Buy supplies qualified hires. Their combined contribution cannot exceed the gap. Borrow uses remaining eligible cross-site hours at the existing transfer rate. Bot reruns eligible tasks including validation. Previously modelled AI and transfers are charged once. Retain protects a share of the assumed capacity loss. No individual attrition scores are used.

Strategic fit is a weighted mean of workshop ratings for internal expertise, flexibility and continuity, scaled from 1–5 to 20–100%. The mix averages selected ratings equally before applying priorities. It is separate from the skill threshold metric in Strategic fit. No option is automatically approved.

### Voice capture roadmap

**Now** — Test the questions in two facilitated workshops using text. Track clarification rounds, time to confirmed input, unit corrections and unsupported answers. Clarify whether the participant means headcount, FTE, hours per person or aggregate hours. Keep input separate from the confirmed model.

**Next pilot** — Add optional push-to-talk per question once interview fields and the transcription route are agreed. Start with role scope and qualitative evidence, then enable FTE, task volume, minutes and planning assumptions. Display recording status, stop, discard and keyboard alternatives. Use an approved transcription processor or verified on-device recognition. Avoid silent fallback to a remote service. Do not retain raw audio by default.

**Workflow** — Authenticated intake endpoint → transcription → proposal extraction → deterministic validation → old/new review → explicit confirmation → scenario recalculation and optional Markdown export. A proposal should carry field, value, unit, period, role, location, original snippet and unresolved questions. Do not allow the transcription workflow to write directly to cases. Reconfirm after scope changes.

**Pilot checks** — Exercise German and English decimal separators, ambiguous weekly vs monthly volumes, ranges, conflicting numbers, corrections, denied microphone access and discarded recordings. Require no automatic writes, explicit verification of every numeric value and a functioning keyboard path. Compare time and correction rates against the text baseline before rollout.

Browser references: [Speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) and [microphone permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## Release 4 · Guided voice answers

Zielmodus — Capture one numeric answer at a time in German or English for a signed-in planning interview. Keep the public example keyboard-only. Validate the session, question, unit and range before returning a proposal. Require both a field review and confirmation of the interview.

1. Open Workforce intelligence in an authenticated workspace. Use a synthetic planning profile. Select Task intelligence and choose the activity. Open Guided intake.
2. Select Deutsch or English and a question. Give a short precise number, optionally with its requested unit. Start recording, then stop within ten seconds. Discard before upload if needed. Only Transcribe sends audio.
3. Check the original transcript and suggested number, then select Use in draft or Discard. Correct the draft using the keyboard. Review inputs shows old and new values. Confirm and apply updates the local simulation only.
4. Monthly productive hours are per FTE. Demand change is cumulative. AI adoption is a percentage. Use monthly volume and minutes per unit. FTE accepts up to two decimals. Other fields require integers. Type corrections, ranges or alternate units manually after resolving them.

The browser converts the clip to mono 16 kHz PCM in memory. A dedicated n8n webhook verifies the active Studio session against the sign-in table. It sends the recording, language and expected unit to the configured Eraneos gateway. No role, notes, session or workspace payload is included in the model prompt. The workflow has no case write path, disables execution payload retention and requests gateway message redaction and no caching. Infrastructure logging and downstream retention require verification by the gateway operator. Avoid personal information. Discarding after dispatch cannot retract an already transmitted request.

Build the workflow using voiceWorkflow() in scripts/build-sbo-voice.mjs and supply the existing authentication table and gateway credential bindings at deployment only. Test a new backend with synthetic audio and isolated session fixtures before enabling it. Check HTTP 401 without a session and HTTP 422 for invalid clips. The standard demo browser test checks that no voice panel appears.

## Release 5 — Conversational workforce interview

Zielmodus — Capture multiple workforce assumptions in a single answer, ask for missing or ambiguous figures, review every proposal and export a traceable Markdown profile. Keep the public demo free of microphone and interview controls.

1. Sign in, choose the planning role and task, then open Workforce intelligence → Scenario planning → Guided intake → Interview agent.
2. Select Deutsch or English. Type a short answer or record up to ten seconds. Only Transcribe and analyse submits the clip. Try “Wir bearbeiten 500 Fälle pro Monat, jeweils 15 Minuten pro Fall.”
3. Inspect the quoted evidence for each number. Accept or skip each proposal. Correct a previous answer with “Korrektur, 550 Fälle pro Monat.” Replace value changes only the draft. Answer clarification questions with explicit numbers and units. Review is blocked while ambiguous fields remain.
4. Add aggregate sources and outstanding questions locally. Review profile compares six measures with the original plan. Confirm and apply updates the simulation only. Changed planning inputs require restarting the interview. Download workforce profile exports an English Markdown draft or confirmed snapshot. Keep the file before closing.
5. The profile inherits role, site, business area, horizon, tasks and minimum skills from the synthetic planning context. Only the selected task receives volume and duration changes. Unanswered fields retain baseline values and appear as open questions. Capacity checks concern the selected task alone.

Build the separate authenticated workflow with voiceWorkflow(true). Bind the existing authentication table and Eraneos credential at deployment. The model receives the latest aggregate answer, language, focus and accepted numeric values. It extracts candidates and nominates a missing field. Server checks restrict evidence, values, units and questions. Audio transcription can be wrong. Always check against the speaker's intended meaning.

The last 30 turns stay in component memory. No transcript is included in Markdown. Source notes and open questions are exported verbatim and never sent to the model. The same gateway retention caveats as for guided voice apply. No personal data. Verify unauthenticated rejection, malformed audio rejection, bilingual synthetic clips, multiple fields, corrections, draft and confirmed downloads, and public demo isolation before release.

## Release 6 — Workforce Discovery Interviewer

Zielmodus — Capture task evidence, ownership, bottlenecks, future skills and automation opportunities in German or English. Separate reviewed statements from suggested experiments and validate the flow before publishing it to authenticated users.

1. Select the role and activity in Task intelligence. Open Scenario planning → Guided intake → Interview agent → Workforce discovery.
2. Choose a language. Type several sentences or record one short example at a time (10 seconds). Use aggregate descriptions only. Avoid names, individual performance information and confidential details.
3. Review the transcript and proposed excerpts. Keep both includes the matching AI experiment. Evidence only keeps the quote. Skip drops that suggestion. Remove finding lets you correct an accepted item. The agent recommends a missing topic and the interviewer can select any topic manually. Coverage counts reviewed topics, not accuracy or readiness.
4. Add sources and open questions. Switch to Planning figures for quantitative assumptions. Review profile before confirming. Qualitative confirmation leaves simulation values unchanged. Combined confirmation applies only reviewed numerical changes. No scenario experiment is applied automatically.
5. Download the Markdown snapshot before closing. A draft can be exported early. The file groups selected excerpts and suggestions under the activity and lists missing topics. Treat exported quotes as interview data.

Build the separate n8n route with voiceWorkflow("discovery"). Bind the Studio authentication table and existing Eraneos credential at deployment. The model receives the current answer, language, focus and covered topic keys only. Audio evidence is checked against the generated transcript, which a reviewer must verify. The earlier retention caveats apply. The session, planning profile, previous excerpts and source notes are excluded from model context.

## Release 7 — Discovery to scenario

Zielmodus — Turn confirmed task evidence into two reviewable alternatives and a projected baseline. Keep calculations deterministic, expose assumptions and require a second decision before changing the local simulation.

1. Choose a role and task. In Guided intake → Interview agent, confirm at least one discovery excerpt. Planning figures are optional. Without a confirmed value the comparison uses the current plan. Select Generate scenarios before closing the session.
2. The protected scenario workflow receives up to 30 confirmed excerpts, their topics and the selected activity name, minutes, primary skill and minimum level. It excludes recordings, raw conversation history, notes and earlier AI suggestions. The Studio verifies the confirmation step locally. The backend checks the session and request format, without storing a signed interview record.
3. Compare the current method, targeted AI and process redesign at the same horizon. Growth applies once to all task volumes. Other activities retain their original effort. Assisted units equal projected task volume times adoption when reduction is positive. Monthly hours equal raw effort less gross savings plus additional review minutes per assisted unit divided by 60. Divide total monthly hours by productive hours per FTE. Shortfall is workload above team capacity before skill or transfer constraints. These figures are scenario assumptions, not staffing recommendations.
4. Inspect the cited evidence and test the assumptions. IDs link hypotheses to excerpts but do not validate their meaning. Verify any negative or conditional statements. Final approvals and options without a cited automation topic receive zero automation credit. The skill scale refers to the current primary requirement. Proposed new capabilities are discussion points.
5. Review the selected alternative and confirm locally. Updates change reduction, review effort and primary level for this task plus any edited inputs. Hours, adoption and demand growth apply across the planner. Its AI redesign view includes other activities and checks skills. Its totals can differ from this isolated comparison. No roster or case is written to the server.
6. Export HTML or CSV before closing. These include cited excerpts. Treat them as interview data. The original Markdown remains a snapshot of the interview.

Build the separate route with voiceWorkflow("scenario") and bind the sign-in table and Eraneos credential at deployment. Check unauthenticated and unconfirmed requests, synthetic quotes, arithmetic, input revisions, human approval controls, both exports and the public example before releasing.

## Release 8 — Workforce Transformation Portfolio

Zielmodus — Aggregate reviewed activities across roles and sites, prevent duplicate capacity, propagate rollout constraints and compare the recommended mix with a manual alternative. Test the public example, protected scenario handoff, dependency rules, recalculation and export round trip.

1. Open Workforce intelligence → Transformation portfolio → Load sample for five synthetic interviews. For your own session, use Scenario planning → Guided intake → Interview agent. After confirmation, Add interview to portfolio captures the current quantitative baseline for that task. For automation, generate alternatives, review and confirm one, then select Add scenario to portfolio. Save the interview separately if you need the original qualitative evidence.
2. Use a single 12, 24 or 60 month scenario horizon. Each role and location has one team roster and five baseline tasks from the synthetic model. Active interviews override individual activities. Duplicate tasks are inactive alternatives. Explicitly select a version. Prerequisites refer to specific versions and must be relinked when switching. Resolve differing team hours, FTE or growth before calculating.
3. Set prerequisite milestones, preparation months and blockers. Preparation begins after the last prerequisite is ready. This models readiness for automation independently of which teams purchase a bot. A blocker suspends downstream savings while baseline work continues. Circular dependencies and removal of referenced tasks are rejected.
4. Choose the coverage deadline and strategic priority. The engine enumerates 32 combinations per team. Eligible mixes are ordered by lowest uncovered FTE at deadline, then at horizon, then highest contribution-weighted strategic fit, then lowest cost. Unused levers are excluded from recommendations. Manual selections may incur costs without useful capacity. Use Restore recommendations to clear all overrides.
5. The planning envelope uses the Workforce options default rates and capacities, independently of edits on that page. It applies demand growth and expected attrition throughout the horizon. Borrow capacity from sites outside the portfolio is reserved equally among same-role teams and consumed once per month subject to skill and task eligibility. Build and Buy represent incremental qualified supply. Bot credits positive net time savings only after review, readiness and lead time. Costs include setup, operating costs and temporary cover for uncovered hours. The structural gap excludes temporary cover. No global budget or hiring constraint is assumed.
6. Save JSON to resume on the same baseline version. Import replaces the portfolio after confirmation. HTML and CSV summarize the decision. Data stays in memory until leaving the workspace, refreshing or clearing. No shared write or new model request. Files can contain scenario descriptions. Handle them as interview material.

## Release 9 — Quarterly roadmap and investment optimizer

Zielmodus — Schedule the portfolio against one shared envelope, compare the cost of the constrained rollout with the current mix and with no measures, and verify that each launch respects capacity, lead time and all later funding limits.

1. In Transformation portfolio load the sample or add confirmed activities. Open Roadmap & investment. The portfolio mix remains available for comparison. Its manual selections are a candidate, not required actions.
2. Select a 12, 24 or 60 month horizon, deadline month, strategic priority and optimization objective. The illustrative total budget is €30,000 times the number of months. Each quarter has €110,000 and 65 person-days by default. Change these fields and press Enter. Launch effort defaults to 18 days for Build, 12 for Buy, 5 for Borrow, 30 for Bot and 6 for Retain. Effort constrains launches and carries no extra charge beyond the assumed setup cost. Changing the horizon resets limits.
3. The engine considers one launch per team and action at the start of any quarter. Setup and implementation days are charged immediately. Operating costs and benefits start after lead time. Automation benefit additionally requires task readiness and positive net savings. Later operating costs must still fit each quarter and the total budget. Unused quarterly capacity does not carry forward.
4. Coverage first minimizes the deadline and final FTE gaps in order, then favors higher strategic fit and lower total costs. Net benefit first minimizes total cost with the coverage ranking as tie-breaker. The bounded search keeps high-ranking and economical partial schedules. It includes the feasible immediate portfolio recommendations and manual plan as candidates. It cannot certify global optimality.
5. The business case compares against covering all unfilled hours at €85 per hour. This cover is outside investment limits but part of total cost. Net benefit equals avoided cover less setup and operating costs. ROI divides net benefit by measure spend. Payback is the first positive quarter-end without a subsequent deficit. Values are undiscounted scenario estimates.
6. Save JSON to persist the assumptions in the local portfolio. Opening Roadmap & investment recalculates the schedule. Export roadmap HTML or CSV to retain a specific decision snapshot. No client data is sent to a solver or model.
