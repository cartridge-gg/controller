---
name: codegen
description: Regenerate GraphQL types from API schema. Use when API schema has changed, GraphQL queries/mutations added or modified, or type errors in API calls.
---

# GraphQL Codegen Skill

Regenerate GraphQL types from API schema.

## Usage

Run when:
- API schema has changed
- GraphQL queries/mutations added or modified
- Type errors in API calls

## Steps

1. Set `CARTRIDGE_GRAPHQL_SCHEMA` to an absolute schema path or development endpoint. Run `pnpm graphql:gen` for keychain and `pnpm --filter @cartridge/controller-ui graphql:gen` for UI.
2. Run `pnpm graphql:check` and review the changes to both `generated.ts` files.
3. Check for any TypeScript errors in files using the API
4. Run `pnpm test` to ensure tests still pass

## Configuration

- Config: `packages/keychain/src/utils/api/codegen.yaml` and `packages/ui/src/utils/api/cartridge/codegen.yaml`

## Notes

- `pnpm build` checks Cartridge documents without introspecting production.
- Generated files should not be manually edited
- Commit generated changes with schema updates
