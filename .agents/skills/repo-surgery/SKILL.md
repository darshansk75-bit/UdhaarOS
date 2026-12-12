---
name: repo-surgery
description: >
  Manual-only deep codebase audit and multi-file dead-code removal using
  dependency tracing and Graphify. Invoke ONLY via /repo-surgery or when
  explicitly asked to audit/purge unused files and dependencies across the repo.
---

# Repo Surgery & Dead-Code Purge

1. **Map before cutting:** If `graphify` is available in the environment, run `python -m graphify .` (or query `graphify-out/`) to trace all inbound/outbound imports, routes, and component callers. Otherwise, run workspace-wide symbol searches for every target file and export.
2. **Verify zero callers:** Confirm every candidate file, function, API endpoint, and CSS class has zero live references across routes, dynamic imports, and config files.
3. **Hard delete:** Physically remove confirmed dead files and dead code blocks—never leave commented-out code or stub exports behind.
4. **Build gate:** Run the project's build/typecheck command after removal to verify zero broken imports.
