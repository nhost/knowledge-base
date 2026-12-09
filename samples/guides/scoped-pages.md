---
title: Pages for a scope
summary: Limiting a page to the users granted a scope.
kind: access
visibility: external
scopeId: pro
sources:
  - kind: manual
    ref: nhost/metadata/databases/default/tables/kb_pages.yaml
---
A scope is a named group of users, such as Pro. A page or category with a
scope is shown only to signed-in users granted that scope, on top of its
visibility level. Staff and editors see every scoped page.

This page has the `pro` scope, so signed-in users without it do not see it.
