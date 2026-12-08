import { createHash } from 'node:crypto';
import { SourceType } from '../../../enums/common/metadata/sourceType';
import type { CatalogResourceLayerSource, ExternalLayerDetails, ExternalLayerSource } from '../../../schemas/basemap/basemapLayerSource.schema';

const IDENTITY_DELIMITER = '|';
const HASH_ALGORITHM = 'sha256';

type BasemapIdSource =
  Pick<CatalogResourceLayerSource, 'type' | 'uniqueness'> | (Pick<ExternalLayerSource, 'type'> & { details: Pick<ExternalLayerDetails, 'url'> });

interface BasemapIdLayer {
  source: BasemapIdSource;
}

function toLayerIdentity(source: BasemapIdSource): string {
  if (source.type === SourceType.CATALOG_RESOURCE) {
    return `${SourceType.CATALOG_RESOURCE}:${JSON.stringify([source.uniqueness.productId, source.uniqueness.productType])}`;
  }
  return `${SourceType.EXTERNAL}:${source.details.url}`;
}

function generateBasemapId(layers: readonly BasemapIdLayer[]): string {
  const canonical = [...new Set(layers.map((layer) => toLayerIdentity(layer.source)))].sort().join(IDENTITY_DELIMITER);
  return createHash(HASH_ALGORITHM).update(canonical).digest('hex');
}

export { generateBasemapId };
export type { BasemapIdLayer, BasemapIdSource };
