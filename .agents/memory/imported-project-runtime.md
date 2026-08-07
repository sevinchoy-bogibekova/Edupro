---
name: Imported project runtime
description: Environment-specific requirements for running the imported EduPro LMS project.
---

The imported project is a Django backend plus a Vite frontend. Vite's config
intentionally fails without `PORT` and `BASE_PATH`, and the combined launcher
must use POSIX `.venv/bin` paths in the Linux Replit environment.

**Why:** The archive's original launcher used Windows virtualenv paths, while
the frontend build configuration does not provide defaults for these values.

**How to apply:** Preserve `PORT=5000` and `BASE_PATH=/` for production
frontend builds, and use `python -m venv` with `.venv/bin/python` and
`.venv/bin/pip` when running the combined app.