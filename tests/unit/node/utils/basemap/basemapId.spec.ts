import { Domain } from '@map-colonies/types';
import { generateBasemapId } from '../../../../../src/node/utils/basemap/basemapId';
import * as browserEntryPoint from '../../../../../src/index';
import { SourceType } from '../../../../../src/enums/common/metadata/sourceType';
import { ResourceResolutionStatus } from '../../../../../src/enums/basemap/resourceResolutionStatus';
import type { BasemapLayerInput, PersistedBasemap } from '../../../../../src/schemas/basemap/basemap.schema';
import type { BasemapLayerSourceInput, BasemapLayerSourceOutput } from '../../../../../src/schemas/basemap/basemapLayerSource.schema';

const XYZ_URL = 'https://tiles.example.test/{z}/{x}/{y}.png';
const OTHER_URL = 'https://other.example.test/{z}/{x}/{y}.png';
const HEX_64 = /^[0-9a-f]{64}$/;

const EXPECTED = {
  noLayers: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  singleExternal: '19d37effff03b8a659c9aca112b1c88798e70bd26d66bb36d914a80c1b44135a',
  singleCatalog: '3254d970ac59b9a2a983f291c5a66c16b2ccef1884c248525fa028fe6604b7cb',
  mixed: '85f0f260b9f4c84ed36265ad30d93ef78db07a7c6209a109cfa18c7ba574ca43',
} as const;

function catalogLayer(productId: string, productType: string, overrides: Partial<Omit<BasemapLayerInput, 'source'>> = {}): BasemapLayerInput {
  return {
    id: `layer-${productId}`,
    order: 0,
    opacity: 1,
    shouldBeUsedInModelDraping: false,
    ...overrides,
    source: { type: SourceType.CATALOG_RESOURCE, domain: Domain.RASTER, uniqueness: { productId, productType } },
  };
}

function externalLayer(url: string, overrides: Partial<Omit<BasemapLayerInput, 'source'>> = {}): BasemapLayerInput {
  return {
    id: `layer-${url}`,
    order: 0,
    opacity: 1,
    shouldBeUsedInModelDraping: false,
    ...overrides,
    source: { type: SourceType.EXTERNAL, details: { protocol: 'XYZ', name: 'external', url } },
  };
}

function basemap(name: string, thumbnailUrl: string, layers: BasemapLayerInput[]): PersistedBasemap {
  return { id: 'ignored', name, thumbnail: { url: thumbnailUrl }, isCurrent: false, isForPreview: false, layers };
}

describe('generateBasemapId', () => {
  describe('output shape', () => {
    it('should return a lowercase 64-character hexadecimal sha256 digest', () => {
      const id = generateBasemapId([catalogLayer('BLUE_MARBLE', 'Orthophoto')]);

      expect(id).toMatch(HEX_64);
      expect(id).toBe(id.toLowerCase());
    });

    it('should match the known digest of a single catalog resource layer', () => {
      expect(generateBasemapId([catalogLayer('BLUE_MARBLE', 'Orthophoto')])).toBe(EXPECTED.singleCatalog);
    });

    it('should match the known digest of a single external layer', () => {
      expect(generateBasemapId([externalLayer(XYZ_URL)])).toBe(EXPECTED.singleExternal);
    });

    it('should match the known digest of a mixed catalog and external basemap', () => {
      expect(generateBasemapId([catalogLayer('BLUE_MARBLE', 'Orthophoto'), externalLayer(XYZ_URL)])).toBe(EXPECTED.mixed);
    });

    it('should hash the empty canonical string when there are no layers', () => {
      expect(generateBasemapId([])).toBe(EXPECTED.noLayers);
    });
  });

  describe('determinism and identity', () => {
    it('should return the same id for repeated calls with the same layers', () => {
      const layers = [catalogLayer('BLUE_MARBLE', 'Orthophoto'), externalLayer(XYZ_URL)];

      expect(generateBasemapId(layers)).toBe(generateBasemapId(layers));
    });

    it('should ignore layer ordering', () => {
      const first = catalogLayer('BLUE_MARBLE', 'Orthophoto');
      const second = externalLayer(XYZ_URL);

      expect(generateBasemapId([first, second])).toBe(generateBasemapId([second, first]));
    });

    it('should ignore duplicate layer identities', () => {
      const layer = externalLayer(XYZ_URL);

      expect(generateBasemapId([layer, layer, layer])).toBe(generateBasemapId([layer]));
    });

    it('should ignore duplicate catalog identities declared with different layer ids and orders', () => {
      const first = catalogLayer('BLUE_MARBLE', 'Orthophoto', { id: 'a', order: 0 });
      const second = catalogLayer('BLUE_MARBLE', 'Orthophoto', { id: 'b', order: 1 });

      expect(generateBasemapId([first, second])).toBe(generateBasemapId([first]));
    });

    it('should ignore layer id, order, opacity and the model draping flag', () => {
      const plain = [catalogLayer('BLUE_MARBLE', 'Orthophoto', { id: 'a', order: 0, opacity: 1, shouldBeUsedInModelDraping: false })];
      const decorated = [catalogLayer('BLUE_MARBLE', 'Orthophoto', { id: 'z', order: 7, opacity: 0.25, shouldBeUsedInModelDraping: true })];

      expect(generateBasemapId(decorated)).toBe(generateBasemapId(plain));
    });

    it('should ignore the basemap name and thumbnail', () => {
      const layers = [catalogLayer('BLUE_MARBLE', 'Orthophoto')];
      const left = basemap('Left', 'https://thumbs.example.test/left.png', layers);
      const right = basemap('Right', 'https://thumbs.example.test/right.webp', layers);

      expect(generateBasemapId(right.layers)).toBe(generateBasemapId(left.layers));
    });

    it('should ignore the external layer protocol, name and extras', () => {
      const bare: BasemapLayerSourceInput = { type: SourceType.EXTERNAL, details: { protocol: 'XYZ', name: 'a', url: XYZ_URL } };
      const decorated: BasemapLayerSourceInput = {
        type: SourceType.EXTERNAL,
        details: { protocol: 'WMTS', name: 'b', url: XYZ_URL, extras: { maximumLevel: 18 } },
      };

      expect(generateBasemapId([{ source: decorated }])).toBe(generateBasemapId([{ source: bare }]));
    });
  });

  describe('resolved and unresolved read representations', () => {
    it('should return the same id for a resolved catalog layer as for its write representation', () => {
      const resolved: BasemapLayerSourceOutput = {
        type: SourceType.CATALOG_RESOURCE,
        domain: Domain.RASTER,
        uniqueness: { productId: 'BLUE_MARBLE', productType: 'Orthophoto' },
        status: ResourceResolutionStatus.RESOLVED,
        layer: { productId: 'BLUE_MARBLE', productType: 'Orthophoto' },
        capabilities: { url: 'https://maps.example.test' },
      };

      expect(generateBasemapId([{ source: resolved }])).toBe(EXPECTED.singleCatalog);
    });

    it('should return the same id for an unresolved catalog layer as for a resolved one', () => {
      const unresolved: BasemapLayerSourceOutput = {
        type: SourceType.CATALOG_RESOURCE,
        domain: Domain.RASTER,
        uniqueness: { productId: 'BLUE_MARBLE', productType: 'Orthophoto' },
        status: ResourceResolutionStatus.UNRESOLVED,
        layer: null,
        capabilities: null,
      };

      expect(generateBasemapId([{ source: unresolved }])).toBe(EXPECTED.singleCatalog);
    });

    it('should return the same id for a resolved external layer as for its write representation', () => {
      const resolved: BasemapLayerSourceOutput = {
        type: SourceType.EXTERNAL,
        details: { protocol: 'XYZ', name: 'external', url: XYZ_URL },
        status: ResourceResolutionStatus.RESOLVED,
      };

      expect(generateBasemapId([{ source: resolved }])).toBe(EXPECTED.singleExternal);
    });
  });

  describe('distinct identities', () => {
    it('should change when productId changes', () => {
      expect(generateBasemapId([catalogLayer('OTHER', 'Orthophoto')])).not.toBe(EXPECTED.singleCatalog);
    });

    it('should change when productType changes', () => {
      expect(generateBasemapId([catalogLayer('BLUE_MARBLE', 'RasterMap')])).not.toBe(EXPECTED.singleCatalog);
    });

    it('should change when an external url changes', () => {
      expect(generateBasemapId([externalLayer(OTHER_URL)])).not.toBe(EXPECTED.singleExternal);
    });

    it('should change when a distinct layer is added', () => {
      expect(generateBasemapId([externalLayer(XYZ_URL), externalLayer(OTHER_URL)])).not.toBe(EXPECTED.singleExternal);
    });

    it('should change when a distinct layer is removed', () => {
      expect(generateBasemapId([externalLayer(XYZ_URL)])).not.toBe(generateBasemapId([externalLayer(XYZ_URL), externalLayer(OTHER_URL)]));
    });

    it('should not confuse a catalog identity with an external one carrying the same text', () => {
      const asExternal = externalLayer(`${JSON.stringify(['BLUE_MARBLE', 'Orthophoto'])}`);

      expect(generateBasemapId([asExternal])).not.toBe(EXPECTED.singleCatalog);
    });

    it('should distinguish productId/productType pairs that concatenate to the same text', () => {
      const left = generateBasemapId([catalogLayer('A', 'BC')]);
      const right = generateBasemapId([catalogLayer('AB', 'C')]);

      expect(left).not.toBe(right);
    });
  });

  describe('special characters', () => {
    it('should handle urls containing quotes, backslashes and non-ascii characters', () => {
      const exotic = 'https://example.test/a"b\\c/אב/{z}/{x}/{y}.png';

      expect(generateBasemapId([externalLayer(exotic)])).toMatch(HEX_64);
      expect(generateBasemapId([externalLayer(exotic)])).not.toBe(EXPECTED.singleExternal);
    });

    it('should handle productIds containing quotes and backslashes', () => {
      expect(generateBasemapId([catalogLayer('a"b\\c', 'Orthophoto')])).toMatch(HEX_64);
    });

    it('should collide when an external url embeds the identity delimiter (known limitation)', () => {
      const crafted = externalLayer(`${OTHER_URL}|${SourceType.EXTERNAL}:${XYZ_URL}`);
      const twoLayers = [externalLayer(XYZ_URL), externalLayer(OTHER_URL)];

      expect(generateBasemapId([crafted])).toBe(generateBasemapId(twoLayers));
    });
  });

  describe('package entry points', () => {
    it('should not be exported from the browser-safe root entry point', () => {
      expect('generateBasemapId' in browserEntryPoint).toBe(false);
    });
  });
});
