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
│  ├─ basemap/         # Runtime basemap helpers, published as `@map-colonies/app-shared/basemap`
│  └─ node/            # Node.js-only helpers, published as `@map-colonies/app-shared/node`
│     └─ utils/
└─ [Configuration files]
```

## Entry points

| Import                             | Runtime           | Contents                                                                 |
| ---------------------------------- | ----------------- | ------------------------------------------------------------------------ |
| `@map-colonies/app-shared`         | Node.js + browser | Enums, Zod schemas and inferred types                                    |
| `@map-colonies/app-shared/basemap` | Node.js + browser | `src/basemap/**` - basemap layer source guards, naming, ordering, selection |
| `@map-colonies/app-shared/node`    | Node.js only      | `src/node/**` - helpers that need Node.js built-ins                      |

The root entry point must stay free of Node.js built-ins: it is bundled into browser applications
(catalog-app), where `node:crypto`, `node:fs` and friends are unavailable without a polyfill.
Anything that needs them belongs under `src/node/`, which browser bundles never import.

Import the root entry point in browser code with `import type` only: at runtime it loads
`@map-colonies/types`, which carries the full EPSG registry (several MB). `@map-colonies/app-shared/basemap`
depends on nothing but this package's own enums, so it is safe to import at runtime in browser bundles
(react-components, catalog-app, mc-web-tools, coordinate-extract-app). A test guards that.

## Basemap helpers

`@map-colonies/app-shared/basemap` holds the framework-neutral logic every basemap consumer needs:

- `isCatalogResourceSource` / `isExternalLayerSource` / `isResolvedCatalogResourceSource` /
  `isUnresolvedCatalogResourceSource` - layer source guards. They take any object carrying the fields they read
  (e.g. GraphQL client models, with no shared type named), and narrow `BasemapLayerSourceOutput` to its matching
  members.
- `getBasemapLayerImagery(source)` - where and how a layer is served: protocol, url and options (an external layer's
  details; a resolved catalog layer's WMTS link, else its first link, with the product as the WMS layer), plus the
  catalog record and capabilities, or the external layer's name. `undefined` when it cannot be served.
- `getBasemapLayerName(source)` - external layer name, else the catalog record's product name, else its product id.
- `sortBasemapLayersByOrder(layers)` - a sorted copy, bottom layer first.
- `findCurrentBasemap(basemaps)` / `findPreviewBasemap(basemaps)` - the Cesium default (`isCurrent`), and the
  OpenLayers preview one (`isForPreview`, falling back to the current one).

Turning layers into map layers (Cesium / OpenLayers) is not done here: that lives in `@map-colonies/react-components`.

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
