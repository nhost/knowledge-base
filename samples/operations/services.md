---
title: Services
summary: What the knowledge base runs on.
kind: services
visibility: internal
sources:
  - kind: manual
    ref: nhost/nhost.toml
---
The knowledge base is a single-page app served as static files, talking to
three backend services:

| Service | Use |
| --- | --- |
| Postgres | Stores categories, pages, sources, feedback and settings |
| GraphQL | Serves the data and enforces each role's permissions |
| Auth | Signs users in and issues the tokens that carry their roles |

The app reads its GraphQL and Auth URLs from `config.json` at startup.
