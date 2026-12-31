/* eslint-disable @typescript-eslint/naming-convention */
// Deep path: the package root also loads its EPSG enums, which browser bundles of the basemap entry must not pull in
import { OGC_ImageryProtocolType, PROPRIETARY_ImageryProtocolType } from '@map-colonies/types/dist/enums/common/metadata/protocolType';

/**
 * The imagery-serving protocols a basemap's external layers actually support - hand-picked out of
 * `@map-colonies/types`'s generic protocol enums, which also cover non-basemap consumers (e.g. WCS, WFS,
 * 3D tiles). Intentionally excludes `WCS`: it's a coverage-query protocol, not a tile-serving one.
 */
export const BasemapSupportedImageryProtocolsType = {
  WMS: OGC_ImageryProtocolType.WMS,
  WMTS: OGC_ImageryProtocolType.WMTS,
  XYZ: OGC_ImageryProtocolType.XYZ,
  OSM: PROPRIETARY_ImageryProtocolType.OSM,
  MAPBOX_STYLE: PROPRIETARY_ImageryProtocolType.MAPBOX_STYLE,
  BING_MAPS: PROPRIETARY_ImageryProtocolType.BING_MAPS,
} as const;
export type BasemapSupportedImageryProtocolsType = (typeof BasemapSupportedImageryProtocolsType)[keyof typeof BasemapSupportedImageryProtocolsType];

export const BASEMAP_SUPPORTED_PROTOCOLS: readonly string[] = Object.values(BasemapSupportedImageryProtocolsType);
/* eslint-enable @typescript-eslint/naming-convention */
