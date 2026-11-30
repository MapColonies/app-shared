/* eslint-disable @typescript-eslint/naming-convention */
import { z } from 'zod';
import { Domain } from '@map-colonies/types';
import { SourceType } from '../../enums/common/metadata/sourceType';
import { ResourceResolutionStatus } from '../../enums/basemap/resourceResolutionStatus';

export const RasterUniquenessSchema = z
  .object({
    productId: z.string().nullish().describe('Raster catalog product id'),
    productType: z.string().nullish().describe('Raster product type (wire values as in @map-colonies/types, e.g. Orthophoto)'),
  })
  .describe(
    'Identifies a raster catalog product by productId + productType. This is also the persisted/portable identity - there is no environment-specific id. Both fields are optional: a missing, empty or unknown value is accepted.'
  );
export type RasterUniqueness = z.infer<typeof RasterUniquenessSchema>;

export const ExternalLayerDetailsSchema = z
  .object({
    protocol: z
      .string()
      .describe(
        'Serving protocol of an external layer. The supported values come from the shared imagery protocol list (WMS, WMTS, XYZ, OSM, MAPBOX_STYLE, BING_MAPS).'
      ),
    name: z.string().refine((value) => value.trim().length > 0, { message: 'details.name must not be empty' }),
    url: z.string().refine((value) => value.trim().length > 0, { message: 'details.url must not be empty' }),
    extras: z.object({}).passthrough().optional().describe('Provider-specific extra fields not covered by protocol/name/url (e.g. WMTS/XYZ options)'),
  })
  .describe(
    'Configuration for an externally-served layer. `protocol`/`name`/`url` are the only interpreted fields; additional provider-specific keys are accepted and stored as-is.'
  );
export type ExternalLayerDetails = z.infer<typeof ExternalLayerDetailsSchema>;

export const CatalogResourceLayerSourceSchema = z
  .object({
    type: z.literal(SourceType.CATALOG_RESOURCE),
    domain: z.literal(Domain.RASTER).describe('Catalog domain of a catalog resource. Only RASTER is currently supported (VECTOR is future scope).'),
    uniqueness: RasterUniquenessSchema,
  })
  .describe('A catalog resource reference, persisted and exported as one.');
export type CatalogResourceLayerSource = z.infer<typeof CatalogResourceLayerSourceSchema>;

export const ExternalLayerSourceSchema = z
  .object({
    type: z.literal(SourceType.EXTERNAL),
    details: ExternalLayerDetailsSchema,
  })
  .describe('An externally-served layer (not a catalog resource), persisted and exported as one.');
export type ExternalLayerSource = z.infer<typeof ExternalLayerSourceSchema>;

export const BasemapLayerSourceInputSchema = z.discriminatedUnion('type', [CatalogResourceLayerSourceSchema, ExternalLayerSourceSchema]);
export type BasemapLayerSourceInput = z.infer<typeof BasemapLayerSourceInputSchema>;

// A read source is the write source plus the outcome of resolving it; external sources need no catalog lookup, so they are always RESOLVED.
export type BasemapLayerSourceOutput<TLayer = unknown, TCapabilities = unknown> =
  // A resolved catalog resource's `layer` is the real catalog record: it always carries its own
  // `uniqueness` identity (productId/productType) merged with whatever else the catalog returns for it
  // (`TLayer`) - see `createBasemapLayerSourceOutputSchema`, which builds this the same way at runtime.
  | (CatalogResourceLayerSource & { status: typeof ResourceResolutionStatus.RESOLVED; layer: RasterUniqueness & TLayer; capabilities: TCapabilities })
  | (CatalogResourceLayerSource & { status: typeof ResourceResolutionStatus.UNRESOLVED; layer: null; capabilities: null })
  | (ExternalLayerSource & { status: typeof ResourceResolutionStatus.RESOLVED });

export function createBasemapLayerSourceOutputSchema<TLayer extends z.AnyZodObject, TCapabilities extends z.ZodTypeAny>(
  layerSchema: TLayer,
  capabilitiesSchema: TCapabilities
): z.ZodType<BasemapLayerSourceOutput<z.infer<TLayer>, z.infer<TCapabilities>>> {
  const resolved = z.literal(ResourceResolutionStatus.RESOLVED);
  const unresolved = z.literal(ResourceResolutionStatus.UNRESOLVED);

  return z
    .union([
      // `layer` = `uniqueness` merged with `layerSchema`: the catalog record always carries its own
      // identity, so `layerSchema` only needs to add whatever else the catalog returns for it.
      CatalogResourceLayerSourceSchema.extend({
        status: resolved,
        layer: RasterUniquenessSchema.merge(layerSchema),
        capabilities: capabilitiesSchema,
      }).describe(
        'A catalog resource as returned by reads, write responses and the import review. Keeps its original reference; present only when status is RESOLVED, meaning both the catalog record and its map server capability were found.'
      ),
      CatalogResourceLayerSourceSchema.extend({ status: unresolved, layer: z.null(), capabilities: z.null() }).describe(
        'A catalog resource reference that could not be resolved against this environment (the catalog record, its map server capability, or both, were not found); layer and capabilities are null until the dangling reference is fixed.'
      ),
      ExternalLayerSourceSchema.extend({ status: resolved }).describe(
        'An externally-served layer as returned by reads. External layers need no resolution, so status is always RESOLVED.'
      ),
    ])
    .describe("A Basemap layer's source, as returned by reads, write responses and the import review.") as unknown as z.ZodType<
    BasemapLayerSourceOutput<z.infer<TLayer>, z.infer<TCapabilities>>
  >;
}
