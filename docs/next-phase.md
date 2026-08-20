# Next Phase

Status: Phase 20 complete  
Recommended task: credentialed approved-provider smoke testing

## Read first

1. `docs/current-state.md`
2. `docs/architecture.md`
3. `docs/data-model.md`
4. `docs/known-issues.md`
5. `packages/provider-adapters/src/types.ts`
6. `packages/provider-adapters/src/adapters.ts`
7. `src/infrastructure/providers/approved/server-provider-runtime.ts`
8. `src/app/api/generations/route.ts`
9. `.env.example`

## Exact task

With credentials supplied by the user through server-side environment
configuration:

1. Run one explicit smoke generation through ChatGPT Images.
2. Run one explicit smoke generation through Nano Banana Pro.
3. Confirm that the provider payload contains exactly the displayed active
   `CLEAN_RENDER_PROMPT`, its checksum, the named size preset mapping, and only
   explicitly included references.
4. Record provider/model identity, date, duration, output MIME and dimensions,
   prompt/payload checksums, and success or recovery state without recording
   credentials or private prompt text.
5. Re-run the relevant route, adapter, persistence, and browser checks.

Prompt-only mode must continue to work before, during, and after this task.
Do not substitute mocks for live acceptance evidence.

## Optional follow-up

After successful live smokes, remove disconnected Hugging Face routes,
authentication code, and dependencies with regression coverage. Commit, push,
release, or deploy only if the user explicitly authorizes that external
change.
