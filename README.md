# App-Shared

A centralized TypeScript package for APPLICATION(S) shared, cross-domain resources, designed to reduce code duplication and improve type safety across Map Colonies services.

## Package Design

This package serves as a single source of truth for shared resources used across Map Colonies applications, following these key principles:
- **Centralization**: Eliminates code duplication across services
- **Type Safety**: Ensures consistent typing across services
- **Modular Architecture**: Organized into clear sub-domains
- **Minimal Dependencies**: Reduces external dependencies for better maintainability

## Package Structure

```
app-shared/
├─ src/
│  ├─ enums/           # Shared enums
│  │  ├─ basemap/      # Basemap-related enums
│  │  └─ common/       # Cross-domain enums
│  ├─ schemas/         # Zod validation schemas (+ inferred types)
│  │  └─ basemap/      # Basemap-related schemas
│  ├─ utils/           # Runtime-agnostic helpers (Node.js and browsers)
│  │  └─ common/
│  └─ node/            # Node.js-only helpers, published as `@map-colonies/app-shared/node`
│     └─ utils/
└─ [Configuration files]
```

## Entry points

| Import                            | Runtime           | Contents                                              |
| --------------------------------- | ----------------- | ----------------------------------------------------- |
| `@map-colonies/app-shared`        | Node.js + browser | Enums, Zod schemas and inferred types, `src/utils/**`  |
| `@map-colonies/app-shared/node`   | Node.js only      | `src/node/**` - helpers that need Node.js built-ins    |

The root entry point must stay free of Node.js built-ins: it is bundled into browser applications
(catalog-app), where `node:crypto`, `node:fs` and friends are unavailable without a polyfill.
Anything that needs them belongs under `src/node/`, which browser bundles never import.

## Basemap ids

`generateBasemapId(layers)` (from `@map-colonies/app-shared/node`) derives a Basemap's id from the
set of its layer identities: a catalog resource layer is identified by `productId` + `productType`,
an external layer by `details.url`. The identities are de-duplicated, sorted, joined with `|` and
hashed with SHA-256, so the id is a lowercase 64-character hex string that depends only on *which*
sources the basemap is built from - not on its name, thumbnail, roles, layer ids, layer order,
opacity, draping flags or catalog resolution state.

It is used to assign the id when a basemap is first created or migrated. An existing basemap keeps
its id for its whole lifetime, even when its layers later change, so the id is not a live checksum
of the current layers.

**Known limitation.** `details.url` is an arbitrary non-blank string, so a url that embeds the `|`
delimiter followed by an `EXTERNAL:` prefix can reproduce the canonical string of two separate
external layers and therefore collide with it. The delimiter is kept as specified; the collision
requires a deliberately crafted url and is pinned by a test.
