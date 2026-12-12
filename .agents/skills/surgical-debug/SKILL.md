---
name: surgical-debug
description: Diagnose and fix runtime errors, failed builds, API 400/500 responses, and broken state flows. Do NOT use for building new features (use pragmatic-code) or CSS layout tweaks (use intentional-ui).
---

# Surgical Debugging Rules

1. **Reproduce & locate first:** Read the exact error message, stack trace, and the 1–2 files named in it before touching any code.
2. **Check boundary mismatches:** Verify `.env` variable names (against `.env.example`), request/response keys (against `CONTRACT.md`), and CORS/auth headers before changing logic.
3. **No band-aid fixes:** Never hide an error with empty `catch {}` blocks, `any` type casts, or hardcoded fallback values that mask broken data flow.
4. **Minimal patch + verify:** Fix only the root cause, delete any temporary debug `console.
