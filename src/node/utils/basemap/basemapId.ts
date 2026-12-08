import { createHash } from 'node:crypto';
import { SourceType } from '../../../enums/common/metadata/sourceType';
import type { CatalogResourceLayerSource, ExternalLayerDetails, ExternalLayerSource } from '../../../schemas/basemap/basemapLayerSource.schema';

/**
 * Separates the individual layer identities inside the canonical string that is hashed.
 *
 * KNOWN LIMITATION: `details.url` is an arbitrary string (the schema only requires it to be
 * non-blank), so a url that itself contains `|EXTERNAL:` produces the same canonical string - and
 * therefore the same id - as two separate external layers. See the README section on basemap ids.
 */
const IDENTITY_DELIMITER = '|';
const HASH_ALGORITHM = 'sha256';

/**
 * Exactly the parts of a layer source the id is derived from, picked off the shared source types.
 * Narrowing it this way means every representation of a layer can be passed in unchanged - the write
 * shape, a persisted basemap, a resolved or unresolved read response, and the generated OpenAPI
 * types - because none of the fields they differ in are part of a layer's identity.
 */
type BasemapIdSource =
  Pick<CatalogResourceLayerSource, 'type' | 'uniqueness'> | (Pick<ExternalLayerSource, 'type'> & { details: Pick<ExternalLayerDetails, 'url'> });

interface BasemapIdLayer {
  source: BasemapIdSource;
}

/**
 * A layer's identity: a catalog resource is identified by its productId + productType, an external
 * layer by its url. Everything else about the layer (its id, order, opacity, draping flag, resolution
 * status and resolved catalog metadata) is deliberately excluded.
 */
function toLayerIdentity(source: BasemapIdSource): string {
  if (source.type === SourceType.CATALOG_RESOURCE) {
    return `${SourceType.CATALOG_RESOURCE}:${JSON.stringify([source.uniqueness.productId, source.uniqueness.productType])}`;
  }
  return `${SourceType.EXTERNAL}:${source.details.url}`;
}

/**
 * Deterministically derives a Basemap's id from the set of its layer identities: duplicates are
 * removed, the remaining identities are sorted and joined, and the result is hashed with SHA-256.
 *
 * The id therefore depends only on *which* sources a basemap is built from - not on the basemap's
 * name, thumbnail, roles, layer ids, layer order or opacity. It is used to assign the id when a
 * basemap is first created (or migrated); an existing basemap keeps its id for its whole lifetime,
 * even when its layers later change.
 *
 * @param layers - the basemap's layers, in any order.
 * @returns a lowercase 64-character hexadecimal SHA-256 digest.
 */
function generateBasemapId(layers: readonly BasemapIdLayer[]): string {
  const canonical = [...new Set(layers.map((layer) => toLayerIdentity(layer.source)))].sort().join(IDENTITY_DELIMITER);
  return createHash(HASH_ALGORITHM).update(canonical).digest('hex');
}

export { generateBasemapId };
export type { BasemapIdLayer, BasemapIdSource };
