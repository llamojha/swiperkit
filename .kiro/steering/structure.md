---
inclusion: always
---

# Architecture boundaries

```text
app definition (YAML/JSON/TS) -> @swiperkit/schema (validate) -> @swiperkit/core (engine) -> @swiperkit/ui (render) -> app
```

## `packages/` MUST NOT

- reference an application domain (food, travel, destinations, nutrition, ...);
- import from `foodsense-app/` or `traveltaste-app/`;
- import React inside `@swiperkit/core` or `@swiperkit/schema`;
- hard-code swipe directions to meanings. Directions map to **semantic action ids** declared in the app definition.

`scripts/check-boundaries.mjs` enforces the first three. A hook runs it whenever a file under `packages/` changes.

## Apps MUST

- use only the public exports of `@swiperkit/*`;
- define behaviour through the app definition wherever possible;
- keep content, theme, trait weights and result presentation inside their own folder.

If an app needs a capability the core lacks, add a **generic** extension point to the core (strategy, callback, config field). Never add an app-specific branch.

## Engine invariants (cover with property-based tests)

1. Every card has at least one valid action.
2. Every declared action resolves to a valid engine transition.
3. Progress never exceeds deck length.
4. A completed deck always produces a result.
5. Preference scores stay inside their declared range.
6. The same input sequence produces the same result (determinism).
7. Serialize -> restore of session state is lossless.
