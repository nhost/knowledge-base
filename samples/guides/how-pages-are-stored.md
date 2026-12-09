---
title: How pages are stored
summary: The tables behind categories, pages, sources and feedback.
kind: data-model
visibility: external
sources:
  - kind: manual
    ref: nhost/migrations/default/1797000000000_kb/up.sql
---
Everything lives in the `kb` schema:

| Table | Holds |
| --- | --- |
| `categories` | Slug, title, description, position, visibility and scope |
| `pages` | One row per page, unique by category and slug, with its Markdown body |
| `page_sources` | What each page is based on |
| `page_feedback` | One "was this helpful" answer per user and page |
| `scopes`, `user_scopes` | Named scopes and the users granted them |
| `settings` | The site title |

Publishing a page sets `published_at` once; later edits keep it.
