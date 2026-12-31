import { Domain } from '@map-colonies/types';
import {
  findPreviewBasemap,
  getBasemapLayerImagery,
  getBasemapLayerName,
  isCatalogResourceSource,
  isExternalLayerSource,
  isResolvedCatalogResourceSource,
  isUnresolvedCatalogResourceSource,
  sortBasemapLayersByOrder,
} from '../../../src/basemap';
import { SourceType } from '../../../src/enums/common/metadata/sourceType';
import { ResourceResolutionStatus } from '../../../src/enums/basemap/resourceResolutionStatus';
import type { BasemapLayerSourceOutput } from '../../../src/schemas/basemap/basemapLayerSource.schema';

type Source = BasemapLayerSourceOutput<{ productName: string }, { id: string }>;

const uniqueness = { productId: 'orthophoto-1', productType: 'Orthophoto' };

const resolvedCatalog: Source = {
  type: SourceType.CATALOG_RESOURCE,
  domain: Domain.RASTER,
  uniqueness,
  status: ResourceResolutionStatus.RESOLVED,
  layer: { ...uniqueness, productName: 'Orthophoto best' },
  capabilities: { id: 'orthophoto-1-Orthophoto' },
};

const unresolvedCatalog: Source = {
  type: SourceType.CATALOG_RESOURCE,
  domain: Domain.RASTER,
  uniqueness,
  status: ResourceResolutionStatus.UNRESOLVED,
  layer: null,
  capabilities: null,
};

const external: Source = {
  type: SourceType.EXTERNAL,
  status: ResourceResolutionStatus.RESOLVED,
  details: { protocol: 'XYZ', name: 'OSM', url: 'https://tiles.example.test/{z}/{x}/{y}.png' },
};

describe('basemap layer helpers', () => {
  describe('#isCatalogResourceSource', () => {
    it('should accept resolved and unresolved catalog resource sources only', () => {
      expect(isCatalogResourceSource(resolvedCatalog)).toBe(true);
      expect(isCatalogResourceSource(unresolvedCatalog)).toBe(true);
      expect(isCatalogResourceSource(external)).toBe(false);
      expect(isCatalogResourceSource(undefined)).toBe(false);
    });

    it('should narrow to the catalog resource members', () => {
      const source: Source = resolvedCatalog;
      if (!isCatalogResourceSource(source)) {
        throw new Error('expected a catalog resource source');
      }
      expect(source.uniqueness.productId).toBe('orthophoto-1');
    });
  });

  describe('#isExternalLayerSource', () => {
    it('should accept external sources only, and narrow to them', () => {
      const source: Source = external;
      if (!isExternalLayerSource(source)) {
        throw new Error('expected an external source');
      }
      expect(source.details.url).toBe('https://tiles.example.test/{z}/{x}/{y}.png');
      expect(isExternalLayerSource(resolvedCatalog)).toBe(false);
      expect(isExternalLayerSource(null)).toBe(false);
    });
  });

  describe('#isResolvedCatalogResourceSource', () => {
    it('should accept a resolved catalog resource only, and narrow to its record and capabilities', () => {
      const source: Source = resolvedCatalog;
      if (!isResolvedCatalogResourceSource(source)) {
        throw new Error('expected a resolved catalog resource source');
      }
      expect(source.layer.productName).toBe('Orthophoto best');
      expect(source.capabilities.id).toBe('orthophoto-1-Orthophoto');
      expect(isResolvedCatalogResourceSource(unresolvedCatalog)).toBe(false);
      expect(isResolvedCatalogResourceSource(external)).toBe(false);
    });

    it('should reject a source claiming to be resolved without a record', () => {
      const source = { type: SourceType.CATALOG_RESOURCE, status: ResourceResolutionStatus.RESOLVED, layer: null };

      expect(isResolvedCatalogResourceSource(source)).toBe(false);
      expect(isUnresolvedCatalogResourceSource(source)).toBe(true);
    });
  });

  describe('#isUnresolvedCatalogResourceSource', () => {
    it('should accept an unresolved catalog resource only', () => {
      expect(isUnresolvedCatalogResourceSource(unresolvedCatalog)).toBe(true);
      expect(isUnresolvedCatalogResourceSource(resolvedCatalog)).toBe(false);
      expect(isUnresolvedCatalogResourceSource(external)).toBe(false);
      expect(isUnresolvedCatalogResourceSource(undefined)).toBe(false);
    });
  });

  describe('#getBasemapLayerName', () => {
    it('should name an external layer by its details name', () => {
      expect(getBasemapLayerName(external)).toBe('OSM');
    });

    it("should name a resolved catalog layer by its record's product name", () => {
      expect(getBasemapLayerName(resolvedCatalog)).toBe('Orthophoto best');
    });

    it('should name an unresolved catalog layer by its product id', () => {
      expect(getBasemapLayerName(unresolvedCatalog)).toBe('orthophoto-1');
    });

    it('should not name a missing source', () => {
      expect(getBasemapLayerName(undefined)).toBeUndefined();
    });
  });

  describe('#getBasemapLayerImagery', () => {
    const catalogWith = (links: { protocol: string; url: string }[]): Source => {
      const source: Source = { ...resolvedCatalog, layer: { ...uniqueness, productName: 'Orthophoto best', links } } as Source;
      return source;
    };

    it('should serve an external layer from its details, its extras as options', () => {
      const source: Source = {
        ...external,
        details: { protocol: 'XYZ', name: 'OSM', url: 'https://osm.test/{z}/{x}/{y}', extras: { maximumLevel: 18 } },
      };

      expect(getBasemapLayerImagery(source)).toEqual({
        protocol: 'XYZ',
        url: 'https://osm.test/{z}/{x}/{y}',
        options: { maximumLevel: 18 },
        name: 'OSM',
      });
    });

    it("should serve a resolved catalog layer from its record's WMTS link, with its record and capabilities", () => {
      const source = catalogWith([
        { protocol: 'WMS', url: 'https://example.test/wms' },
        { protocol: 'WMTS', url: 'https://example.test/wmts' },
      ]);

      const imagery = getBasemapLayerImagery(source);

      expect(imagery).toMatchObject({
        protocol: 'WMTS',
        url: 'https://example.test/wmts',
        options: {},
        capabilities: { id: 'orthophoto-1-Orthophoto' },
      });
      expect(imagery?.record).toBe((source as { layer: unknown }).layer);
    });

    it("should fall back to the record's first link, naming the product as the WMS layer", () => {
      const imagery = getBasemapLayerImagery(catalogWith([{ protocol: 'WMS', url: 'https://example.test/wms' }]));

      expect(imagery).toMatchObject({ protocol: 'WMS', url: 'https://example.test/wms', options: { layers: 'orthophoto-1' } });
    });

    it('should not serve a layer without a link, an unresolved catalog layer, or a missing source', () => {
      expect(getBasemapLayerImagery(catalogWith([]))).toBeUndefined();
      expect(getBasemapLayerImagery(unresolvedCatalog)).toBeUndefined();
      expect(getBasemapLayerImagery(undefined)).toBeUndefined();
    });
  });

  describe('#sortBasemapLayersByOrder', () => {
    it('should sort a copy by ascending order, a missing order counting as 0', () => {
      const layers = [{ id: 'top', order: 2 }, { id: 'unordered' }, { id: 'middle', order: 1 }];

      const sorted = sortBasemapLayersByOrder(layers);

      expect(sorted.map((layer) => layer.id)).toEqual(['unordered', 'middle', 'top']);
      expect(layers.map((layer) => layer.id)).toEqual(['top', 'unordered', 'middle']);
    });
  });

  describe('#findPreviewBasemap', () => {
    it('should prefer the basemap marked for preview', () => {
      const basemaps = [
        { id: 'current', isCurrent: true, isForPreview: false },
        { id: 'preview', isCurrent: false, isForPreview: true },
      ];

      expect(findPreviewBasemap(basemaps)?.id).toBe('preview');
    });

    it('should fall back to the current basemap', () => {
      const basemaps = [
        { id: 'other', isCurrent: false, isForPreview: false },
        { id: 'current', isCurrent: true, isForPreview: false },
      ];

      expect(findPreviewBasemap(basemaps)?.id).toBe('current');
    });

    it('should find none when no basemap is for preview or current', () => {
      expect(findPreviewBasemap([{ id: 'a', isCurrent: false, isForPreview: false }])).toBeUndefined();
    });
  });

  describe('entry point', () => {
    it('should not load @map-colonies/types, so browser bundles stay free of its EPSG data', () => {
      jest.isolateModules(() => {
        jest.doMock('@map-colonies/types', () => {
          throw new Error('@map-colonies/types must not be loaded by the basemap entry point');
        });

        expect(() => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('../../../src/basemap');
        }).not.toThrow();
      });
    });
  });
});
