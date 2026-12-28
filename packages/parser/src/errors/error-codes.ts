export const ErrorCodes = {
  YAML_PARSE_ERROR: 'mdma/yaml-parse-error',
  SCHEMA_VALIDATION_ERROR: 'mdma/schema-validation-error',
  UNKNOWN_COMPONENT_TYPE: 'mdma/unknown-component-type',
  DUPLICATE_COMPONENT_ID: 'mdma/duplicate-component-id',
  /**
   * @deprecated Never emitted. `@mobile-reality/mdma-validator` reports malformed bindings
   * under its `binding-syntax` rule.
   */
  INVALID_BINDING: 'mdma/invalid-binding',
  /**
   * @deprecated Never emitted: one document does not show whether a target came in an earlier
   * message. `@mobile-reality/mdma-validator` reports these under its `binding-resolution` rule.
   */
  UNRESOLVED_BINDING: 'mdma/unresolved-binding',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
