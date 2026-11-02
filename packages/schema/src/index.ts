// @swiperkit/schema -- application definition schema.
// The full schema is defined by the `swiper-schema` spec in .kiro/specs/.
export { SCHEMA_VERSION, SchemaVersionSchema, isCompatibleVersion } from "./version.js";
export {
  JsonPrimitiveSchema,
  JsonValueSchema,
  FieldPathSchema,
  IdSchema,
  ActionIdSchema,
  TraitIdSchema,
  CardIdSchema,
  FunctionNameSchema,
} from "./primitives.js";
export type {
  JsonPrimitive,
  JsonValue,
  FieldPath,
  ActionId,
  TraitId,
  CardId,
} from "./primitives.js";
export { formatPath } from "./api.js";
export type { Issue, ParseResult } from "./api.js";
