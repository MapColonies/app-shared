import type { IMetadataCommonModel } from '@map-colonies/types';
import { ProtocolType } from '@map-colonies/types/dist/enums/common/metadata/protocolType';
import { ResourceResolutionStatus } from '../enums/basemap/resourceResolutionStatus';
import { SourceType } from '../enums/common/metadata/sourceType';
import type { Basemap, BasemapLayerOutput } from '../schemas/basemap/basemap.schema';
import type {
  BasemapLayerSourceOutput,
  CatalogResourceLayerSource,
  ExternalLayerDetails,
  ExternalLayerSource,
  RasterUniqueness,
} from '../schemas/basemap/basemapLayerSource.schema';

const WMTS_PROTOCOL = ProtocolType.WMTS;
const WMS_PROTOCOL = ProtocolType.WMS;

const findCurrentBasemap = <TBasemap extends Partial<Pick<Basemap, 'isCurrent'>>>(basemaps: readonly TBasemap[]): TBasemap | undefined => {
  const current = basemaps.find((basemap) => {
    const isCurrent = basemap.isCurrent === true;
    return isCurrent;
  });
  return current;
};

export interface BasemapLayerImagery extends Pick<ExternalLayerDetails, 'protocol' | 'url'>, Partial<Pick<ExternalLayerDetails, 'name'>> {
  options: Record<string, unknown>;
  record?: unknown;
  capabilities?: unknown;
}

export const isCatalogResourceSource = <TSource extends Partial<Pick<BasemapLayerSourceOutput, 'type'>>>(
  source: TSource | null | undefined
): source is TSource & Pick<CatalogResourceLayerSource, 'type'> => {
  const isCatalogResource = source?.type === SourceType.CATALOG_RESOURCE;
  return isCatalogResource;
};

export const isExternalLayerSource = <TSource extends Partial<Pick<BasemapLayerSourceOutput, 'type'>>>(
  source: TSource | null | undefined
): source is TSource & Pick<ExternalLayerSource, 'type'> => {
  const isExternal = source?.type === SourceType.EXTERNAL;
  return isExternal;
};

export const isResolvedCatalogResourceSource = <TSource extends Partial<Pick<BasemapLayerSourceOutput, 'type' | 'status'>> & { layer?: unknown }>(
  source: TSource | null | undefined
): source is TSource & Pick<CatalogResourceLayerSource, 'type'> & { status: typeof ResourceResolutionStatus.RESOLVED } => {
  const isResolved = isCatalogResourceSource(source) && source.status === ResourceResolutionStatus.RESOLVED && source.layer != null;
  return isResolved;
};

export const isUnresolvedCatalogResourceSource = (
  source: (Partial<Pick<BasemapLayerSourceOutput, 'type' | 'status'>> & { layer?: unknown }) | null | undefined
): boolean => {
  const isUnresolved = isCatalogResourceSource(source) && !isResolvedCatalogResourceSource(source);
  return isUnresolved;
};

export const getBasemapLayerName = (
  source:
    | (Partial<Pick<BasemapLayerSourceOutput, 'type'>> & {
        details?: Partial<Pick<ExternalLayerDetails, 'name'>>;
        layer?: (Partial<RasterUniqueness> & Partial<Pick<IMetadataCommonModel, 'productName'>>) | null;
        uniqueness?: Partial<RasterUniqueness>;
      })
    | null
    | undefined
): string | undefined => {
  if (isExternalLayerSource(source)) {
    const externalName = source.details?.name;
    return externalName;
  }
  if (!isCatalogResourceSource(source)) {
    return undefined;
  }
  const catalogName = source.layer?.productName ?? source.uniqueness?.productId;
  return catalogName;
};

export const getBasemapLayerImagery = (
  source:
    | (Partial<Pick<BasemapLayerSourceOutput, 'type' | 'status'>> & {
        details?: Partial<ExternalLayerDetails>;
        layer?: (Partial<RasterUniqueness> & { links?: readonly { protocol?: string; url?: string }[] | null }) | null;
        capabilities?: unknown;
      })
    | null
    | undefined
): BasemapLayerImagery | undefined => {
  if (isExternalLayerSource(source)) {
    const { protocol, name, url, extras } = source.details ?? {};
    const externalImagery = protocol !== undefined && url !== undefined ? { protocol, url, options: { ...extras }, name } : undefined;
    return externalImagery;
  }
  if (!isResolvedCatalogResourceSource(source)) {
    return undefined;
  }
  const { layer: record, capabilities } = source;
  const link =
    record?.links?.find((recordLink) => {
      const isWmts = recordLink.protocol === WMTS_PROTOCOL;
      return isWmts;
    }) ?? record?.links?.[0];
  if (link?.protocol === undefined || link.url === undefined) {
    return undefined;
  }
  const options = link.protocol === WMS_PROTOCOL ? { layers: record?.productId } : {};
  const catalogImagery = { protocol: link.protocol, url: link.url, options, record, capabilities };
  return catalogImagery;
};

export const sortBasemapLayersByOrder = <TLayer extends Partial<Pick<BasemapLayerOutput, 'order'>>>(layers: readonly TLayer[]): TLayer[] => {
  const sorted = [...layers].sort((first, second) => {
    const difference = (first.order ?? 0) - (second.order ?? 0);
    return difference;
  });
  return sorted;
};

export const findPreviewBasemap = <TBasemap extends Partial<Pick<Basemap, 'isCurrent' | 'isForPreview'>>>(
  basemaps: readonly TBasemap[]
): TBasemap | undefined => {
  const forPreview = basemaps.find((basemap) => {
    const isForPreview = basemap.isForPreview === true;
    return isForPreview;
  });
  const preview = forPreview ?? findCurrentBasemap(basemaps);
  return preview;
};
