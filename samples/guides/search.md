---
title: Search
summary: How the search box ranks pages.
kind: functions
visibility: external
sources:
  - kind: manual
    ref: nhost/migrations/default/1797000000000_kb/up.sql
---
The search box calls the `search_pages` function, which matches a full-text
query against each page's title, summary and body, in that order of weight.

The function runs with the caller's permissions, so a search never returns a
page the reader could not open.
