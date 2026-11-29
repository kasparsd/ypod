# Agent Guidelines

- This is a greenfield project. Do not spend effort on data migrations, backward compatibility, or preserving behavior for hypothetical existing users.

- Existing project conventions and earlier implementation choices are not constraints: prefer a clean design and change them when a better approach serves the task.

- Create `docs/plans/{feature-description}.md` when starting work on any feature to capture the plan, goals and progress as todos, for sharing the work across agent sessions and preserving the memory of the work. Use an existing doc if it aligns or you're working on a followup. When a plan is fully implemented, move its lasting decisions into the canonical docs and its validation into `docs/checkpoints/`, then delete it; open work that needs the owner belongs in the roadmap.

- Canonical documentation is organized by concern in `docs/`. Update the relevant document in place when a decision changes; don't create a parallel review or summary file for the same concern. `docs/research/` holds planning inputs and `docs/checkpoints/` holds dated evidence; neither is canonical.

- Always use soft-line breaks (not hard) for documentation.

- The app architecture follows [fedi-tap](https://github.com/kasparsd/fedi-tap): a static Svelte app, no backend of its own, protocol code in `src/lib/` behind a backend seam, a strict CSP, a mock world for development and tests. Keep it that way: a new kind of source is a new backend in `src/lib/`, not a branch in `state.svelte.js`.

- Run `npm run validate` before committing. Run `npm run e2e` when behavior changes (set `CHROMIUM_PATH` to use an installed Chromium).
