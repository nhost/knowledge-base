---
title: Restoring a deleted page
summary: What to do when a page was deleted by mistake.
kind: runbook
visibility: internal
sources:
  - kind: runbook
    ref: operations/restoring-a-page
  - kind: manual
    ref: README.md
---
Deleting a page also deletes its sources and feedback.

1. If the page came from a content folder, load that folder again; it
   restores every page in it and keeps pages added in the editor.
2. Otherwise, restore the page from the latest database backup into a
   scratch database and copy the row back.
3. Check the page's visibility and scope before publishing it again.
