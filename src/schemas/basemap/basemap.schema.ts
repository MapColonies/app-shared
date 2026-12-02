/* eslint-disable @typescript-eslint/naming-convention */
import { z } from 'zod';
import { type BasemapLayerSourceOutput, BasemapLayerSourceInputSchema, createBasemapLayerSourceOutputSchema } from './basemapLayerSource.schema';

const MIN_OPACITY = 0;
const MAX_OPACITY = 1;
const MIN_ORDER = 0;

const BasemapLayerBaseSchema = z.object({
  id: z.string(),
  order: z
    .number()
    .int()
    .min(MIN_ORDER)
    .describe("Zero-based rendering order of this layer among the Basemap's layers; lower values render first (bottom)."),
  opacity: z.number().min(MIN_OPACITY).max(MAX_OPACITY).describe('Layer opacity, from 0 (fully transparent) to 1 (fully opaque).'),
  shouldBeUsedInModelDraping: z.boolean().optional().describe('Only meaningful for layer sources eligible for 3D model draping.'),
});

export const BasemapThumbnailSchema = z
  .object({
    url: z.string().refine((value) => value.trim().length > 0, {
      message: 'thumbnail.url must not be empty - upload a thumbnail via POST /basemaps/thumbnails first',
    }),
  })
  .describe(
    'A persisted thumbnail reference. The binary image itself lives in data-service (uploaded via catalog-web-app-bff); only its URL is part of the Basemap configuration.'
  );
export type BasemapThumbnail = z.infer<typeof BasemapThumbnailSchema>;

export const BasemapLayerInputSchema = BasemapLayerBaseSchema.extend({
  source: BasemapLayerSourceInputSchema,
});
export type BasemapLayerInput = z.infer<typeof BasemapLayerInputSchema>;

export const BasemapWriteInputSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .refine((value) => value.trim().length > 0, { message: 'name must not be empty' }),
    thumbnail: BasemapThumbnailSchema,
    isCurrent: z.boolean().describe('At most one Basemap may have isCurrent=true. Default for the Cesium map viewer.'),
    isForPreview: z
      .boolean()
      .describe('At most one Basemap may have isForPreview=true. Default for OpenLayers preview viewers. Independent of isCurrent.'),
    layers: z.array(BasemapLayerInputSchema),
  })
  .describe(
    'Same shape as a persisted Basemap, minus the server-assigned id. Catalog layer sources are references (no status, layer or capabilities).'
  );
export type BasemapWriteInput = z.infer<typeof BasemapWriteInputSchema>;

export const PersistedBasemapSchema = BasemapWriteInputSchema.extend({
  id: z.string(),
}).describe('A persisted Basemap: the write shape (name/thumbnail/isCurrent/isForPreview/layers) plus its server-assigned id.');
export type PersistedBasemap = z.infer<typeof PersistedBasemapSchema>;

export interface BasemapLayerOutput<TLayer = unknown, TCapabilities = unknown> extends Omit<BasemapLayerInput, 'source'> {
  source: BasemapLayerSourceOutput<TLayer, TCapabilities>;
}

export function createBasemapLayerOutputSchema<TLayer extends z.AnyZodObject, TCapabilities extends z.ZodTypeAny>(
  layerSchema: TLayer,
  capabilitiesSchema: TCapabilities
): z.ZodType<BasemapLayerOutput<z.infer<TLayer>, z.infer<TCapabilities>>> {
  return BasemapLayerBaseSchema.extend({
    source: createBasemapLayerSourceOutputSchema(layerSchema, capabilitiesSchema),
  }).describe(
    'A Basemap layer as returned by reads, write responses and the import review. A catalog source is RESOLVED only when both the catalog record and its map server capability were found (layer and capabilities are then set); otherwise it is UNRESOLVED and layer and capabilities are null. External sources are always RESOLVED.'
  );
}

export interface Basemap<TLayer = unknown, TCapabilities = unknown> extends Omit<PersistedBasemap, 'layers'> {
  layers: BasemapLayerOutput<TLayer, TCapabilities>[];
}

export function createBasemapSchema<TLayer extends z.AnyZodObject, TCapabilities extends z.ZodTypeAny>(
  layerSchema: TLayer,
  capabilitiesSchema: TCapabilities
): z.ZodType<Basemap<z.infer<TLayer>, z.infer<TCapabilities>>> {
  return PersistedBasemapSchema.extend({
    layers: z.array(createBasemapLayerOutputSchema(layerSchema, capabilitiesSchema)),
  });
}
