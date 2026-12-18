import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { isExecutableDefinitionNode, parse, print } from "graphql";

function documents(source) {
  return parse(source)
    .definitions.filter(isExecutableDefinitionNode)
    .map(print);
}

for (const directory of [
  "packages/keychain/src/utils/api",
  "packages/ui/src/utils/api/cartridge",
]) {
  const expected = globSync(`${directory}/**/*.graphql`).flatMap((file) =>
    documents(readFileSync(file, "utf8")),
  );
  const generated = readFileSync(`${directory}/generated.ts`, "utf8");
  const templates = generated.matchAll(
    /export const \w+(?:Document|FragmentDoc) = `([^`]+)`/g,
  );
  const actual = Array.from(templates).flatMap(([, body]) =>
    documents(body.replace(/\$\{\w+FragmentDoc\}/g, "")),
  );
  assert.deepEqual(
    actual.sort(),
    expected.sort(),
    `Stale GraphQL documents in ${directory}. Regenerate as described in README.md.`,
  );
}
