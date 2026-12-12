# Project Rules & Skill Router

## Reply Format (Always Active)
- Lead immediately with code, diffs, or commands—zero preambles, greetings, or closing summaries.
- Use numbered steps for sequences and at most 5 short bullets per list.
- Keep explanations under 3 sentences unless I explicitly ask for a deep dive.
- Always check `CONTRACT.md` before changing any IndexedDB table, Mongoose model, or API payload.
- All UI must be responsive for both mobile (`< lg`, touch targets `min-h-11`, PWA-ready) and desktop (`lg:+`) without breaking either layout.

## Strict Skill Loading (Read Max 1 Skill Per Turn)
Never open a `SKILL.md` unless the current prompt matches its exact domain:
- `pragmatic-code` — Any backend, API, Dexie DB, sync logic, or feature deletion task.
- `intentional-ui` — Any component layout, styling, page design, or responsive UI task.
- `clean-copy` — Any UI microcopy, reminder templates, error text, or `README.md` writing.
- `surgical-debug` — Any runtime error, failed build, API 400/500 response, or broken state flow.
- `repo-surgery` — ONLY when I type `/repo-surgery` or ask for a multi-file dead-code/dependency audit.