# Versioned organisational knowledge and adaptive role design

Selected scope (1 December 2026): reconciliation, prepared P1 proposals, adaptive SME clarification, Radar v1.2 research coverage, version-bound handoffs, and scenario-aware upskilling. n8n remains the runtime. Langdock is a temporary source, not a live dependency.

## Source integration

Run `node scripts/prepare-langdock-knowledge.mjs <private-DEKRA-outputs-folder>` locally. It reads the pinned P1 and Radar v1.2 artifacts and writes only gitignored `.local` outputs. Original JRDs, source catalogue, existing cases, baselines, approvals and archive state are not replaced. Manifest SHA-256 values bind exact source files. Profile packages and the external radar live in a separate private knowledge table. The hot workspace stores only the package summary and scoped research hints; normal reads, status checks and agent completion do not reload the complete bank. Prepared-role reads fetch one role; explicit radar queries fetch only its library partition before returning 35 rows. A separate protected installation uses CAS and checks the current source-catalogue digest before adding the knowledge package.

Reconciliation result: 825 exact four-section JRD matches, 977 exact concept/name/category/definition/four-anchor matches out of 1,011 package concepts; 34 concept differences held, one Studio-only concept retained. 784 P1 role proposals are compatible; 41 are held in full rather than partially dropping requirements. No automatic fuzzy identity merge or preferred-ID assignment is performed.

Radar retains all 973 screened skills and 2,919 horizon cells. Held identities remain visible with explicit mapping status and cannot initialise role requirements. Source-backed research covers 135; 838 are pending. Germany/EU external research is not confirmed local demand. The five-distinct-evidenced-skill gate for a scoped role research run is unchanged. Library findings do not masquerade as a newly completed scoped research run.

## User interaction

Role profiles loads the selected role’s prepared proposal on demand. Applying requires an empty saved profile and exact case/package versions. It imports estimates, concrete applications and deciding questions. Questions are shown two at a time; answered and parked states retain actor, event and source binding. Parked is unresolved. Recording an answer never changes a proficiency level automatically. Linked requirements are marked for review, then the user can request a bounded refinement run, inspect its exact-JRD-bound result, and explicitly replace the working requirements. Existing baselines and source JRD stay intact. These are organisational role requirements, not employee ratings.

Knowledge provides search, research-status filters, paged horizon comparison and cell evidence/assumptions. Only 35 rows/cells are transferred per page; the private profile bank is excluded from workspace/status responses. Coverage, external priority, evidential confidence and local relevance remain separate.

Upskilling uses the current requirements/baseline and a still-source-compatible separate future profile. New output fields distinguish current gap, conditional future need and clarification, plus horizon, qualitative estimated effort/reason and priority/reason. No provider, course availability, price or empirical learning duration is invented. Existing formats remain backward compatible.

## Handoff and governance

Starts freeze organisation, role, case version, requirement digest, canonical catalogue digest and installed knowledge package ID. Completion/adoption rejects drift. A model cannot choose its tenant or supply authoritative bindings. Cancelled or stale runs cannot silently apply results. Profile clarification binds the exact currently reviewed version.

Governance is HRBP validation → separate Business SME-lead profile approval; CoE publishes catalogue successors. Owner/Developer/User are platform roles, not business release authority. Formal business approval/publishing commands remain disabled; enabling these is outside the selected scope and requires verified named authority.

## Multiple organisations

Each organisation uses separate workspace/authentication/cache tables and worker/auth workflows. The trusted authentication store supplies `organizationId`; body fields never determine routing. The command handler denies every cross-organisation read/write. Compact client caches refuse cross-tenant merges. Sessions are bound to an allowlisted configured endpoint; switching clears the previous session/cache. Configure `NEXT_PUBLIC_SBO_ORGANIZATIONS` as an array of `{id,label,personalApiUrl}` after provisioning.

`node scripts/prepare-organisation.mjs customer-id "Customer name"` generates private, inactive customer templates and an empty workspace plus provisioning requirements. It never clones DEKRA source material, passwords, sessions or members. It does not create access, resources or production tenants. Only DEKRA is provisioned in this release. A new customer requires unique table/credential/workflow bindings, authorised sources, named membership and isolation acceptance before its endpoint is added to the registry. This deliberately does not claim that locally prepared templates establish production tenant isolation for a customer that has not been deployed.

## Deployment and verification

Build the workflow templates, deploy the owned Studio workflows, then install the private package. Public deployment contains no internal bank or radar artifact. Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run workflow:build`, `npm run build`. Acceptance includes wrong-tenant reads/writes, cache isolation, stale profile/catalogue/package rejection, preserved baselines, source immutability and live UI checks. Existing 14 test cases remain archived; any new technical acceptance case is also archived after testing.

Known inherited source limits remain recorded: three independent source retrieval rechecks, fine-grained claim locator recommendations, and Specialist/Word/CSV export parity findings. Imported material is research/proposal input, not a semantic certification or production approval.
