---
title: Who can edit
summary: The roles behind reading and editing.
kind: access
visibility: internal
sources:
  - kind: manual
    ref: nhost/metadata/databases/default/tables/kb_pages.yaml
---
Requests run as one of four roles:

| Role | Reads | Writes |
| --- | --- | --- |
| `public` | Published public pages | Nothing |
| `reader` | Published public and external pages, within their scopes | Their own feedback |
| `staff` | Every published page | Their own feedback |
| `editor` | Everything, drafts included | Categories, pages and sources |

This page is internal inside an external category, so signed-in users see the
category but not this page.
