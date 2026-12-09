---
title: Visibility levels
summary: Who can read a page at each visibility level.
kind: access
visibility: external
sources:
  - kind: manual
    ref: nhost/migrations/default/1797000000000_kb/up.sql
---
Every category and page has one of three visibility levels:

| Level | Who reads it |
| --- | --- |
| `public` | Anyone, signed in or not |
| `external` | Signed-in users |
| `internal` | Staff and editors |

A page is never less restricted than its category: a public page in an
external category would still be hidden from visitors, so the content tools
reject it.

Drafts are visible to editors only, whatever their visibility.
