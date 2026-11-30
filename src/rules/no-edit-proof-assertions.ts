import { defineRule } from "@oxlint/plugins";

import {
  variableFor,
  propertyName,
  apiReference,
  expectModules,
  staticPropertyName,
  unwrapExpression,
} from "../shared/index.ts";
import { isNullishValue } from "../shared/object-properties.ts";
import { ubqAssertion, ubqFunction } from "../shared/ubqtest.ts";
import { isStringLiteral } from "../vendor/anti-slop/effect/shared/tagged-values.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

type Claim =
  | { readonly kind: "present"; readonly value: ESTree.Node }
  | { readonly kind: "type"; readonly value: ESTree.Node; readonly type: string }
  | { readonly kind: "property"; readonly value: ESTree.Node };

const presenceMatchers = new Map<string, boolean>([
  ["toBeDefined", false],
  ["toBeTruthy", false],
  ["toBeUndefined", true],
  ["toBeFalsy", true],
  ["toBeNull", true],
]);

const equalityMatchers = new Set(["toBe", "toEqual", "toStrictEqual"]);

const ubqEqualityMethods = new Set(["equal", "deepEqual"]);

const ubqPatternMethods = new Set(["match", "matchOnly"]);

const presencePatternMethods = new Set(["match"]);

const typeofNames = new Set([
  "bigint",
  "boolean",
  "function",
  "number",
  "object",
  "string",
  "symbol",
]);

function typeofClaim(node: ESTree.Node, type: ESTree.Node | undefined): Claim | null {
  return node.type === "UnaryExpression" && node.operator === "typeof" && isStringLiteral(type)
    ? { kind: "type", value: node.argument, type: type.value }
    : null;
}

function anyPattern(sourceCode: SourceCode, node: ESTree.Node) {
  const value = unwrapExpression(node);

  return value.type === "MemberExpression" && ubqFunction(sourceCode, value.object) === "any"
    ? staticPropertyName(value)
    : null;
}

function patternClaim(
  sourceCode: SourceCode,
  method: string,
  value: ESTree.Node,
  pattern: ESTree.Node,
): Claim | null {
  const name = anyPattern(sourceCode, pattern);

  if (name === "defined") {
    return { kind: "present", value };
  }

  if (name !== null && typeofNames.has(name)) {
    return { kind: "type", value, type: name };
  }

  const object = unwrapExpression(pattern);

  return presencePatternMethods.has(method) &&
    object.type === "ObjectExpression" &&
    object.properties.length > 0 &&
    object.properties.every(
      (property) => property.type === "Property" && anyPattern(sourceCode, property.value) !== null,
    )
    ? { kind: "property", value }
    : null;
}

function ubqClaim(sourceCode: SourceCode, node: ESTree.CallExpression): Claim | null {
  const assertion = ubqAssertion(sourceCode, node);
  const [value, expected] = assertion?.arguments ?? [];

  if (assertion === null || value === undefined) {
    return null;
  }

  if (assertion.method === null) {
    return { kind: "present", value };
  }

  if (expected === undefined) {
    return null;
  }

  if (ubqEqualityMethods.has(assertion.method)) {
    return typeofClaim(value, expected);
  }

  if (assertion.method === "notEqual") {
    return isNullishValue(sourceCode, expected) ? { kind: "present", value } : null;
  }

  return ubqPatternMethods.has(assertion.method)
    ? patternClaim(sourceCode, assertion.method, value, expected)
    : null;
}

function expectation(sourceCode: SourceCode, node: ESTree.CallExpression) {
  if (node.callee.type !== "MemberExpression") {
    return null;
  }

  const matcher = propertyName(node.callee);
  let target = node.callee.object;
  let negated = false;

  if (target.type === "MemberExpression" && propertyName(target) === "not") {
    negated = true;
    target = target.object;
  }

  if (!matcher || target.type !== "CallExpression") {
    return null;
  }

  const [actual] = target.arguments;

  if (actual === undefined) {
    return null;
  }

  const callee =
    target.callee.type === "MemberExpression" && propertyName(target.callee) === "soft"
      ? target.callee.object
      : target.callee;

  const api = apiReference(sourceCode, callee);

  if (api?.name !== "expect" || !expectModules.has(api.module)) {
    return null;
  }

  return { matcher, negated, actual, expected: node.arguments };
}

function dynamicImport(node: ESTree.Expression | null) {
  return node?.type === "AwaitExpression" && node.argument.type === "ImportExpression";
}

function importKind(sourceCode: SourceCode, node: ESTree.Node) {
  if (node.type !== "Identifier") {
    return null;
  }

  const variable = variableFor(sourceCode, node);
  const definition = variable?.defs.length === 1 ? variable.defs[0] : undefined;

  if (definition === undefined) {
    return null;
  }

  if (definition.type === "ImportBinding") {
    return definition.node.type === "ImportNamespaceSpecifier" ? "namespace" : "binding";
  }

  if (
    definition.type === "Variable" &&
    definition.parent?.type === "VariableDeclaration" &&
    definition.parent.kind === "const" &&
    definition.node.type === "VariableDeclarator" &&
    dynamicImport(definition.node.init)
  ) {
    return definition.node.id.type === "Identifier" ? "namespace" : "binding";
  }

  return null;
}

function importedValue(sourceCode: SourceCode, node: ESTree.Node) {
  if (node.type === "Identifier") {
    return importKind(sourceCode, node) !== null;
  }

  return (
    node.type === "MemberExpression" &&
    propertyName(node) !== null &&
    importKind(sourceCode, node.object) === "namespace"
  );
}

function expectClaim(sourceCode: SourceCode, node: ESTree.CallExpression): Claim | null {
  const found = expectation(sourceCode, node);

  if (found === null) {
    return null;
  }

  const { matcher, negated, actual } = found;
  const [first] = found.expected;

  if (presenceMatchers.has(matcher)) {
    return presenceMatchers.get(matcher) === negated ? { kind: "present", value: actual } : null;
  }

  if (negated || !isStringLiteral(first)) {
    return null;
  }

  if (matcher === "toBeTypeOf") {
    return { kind: "type", value: actual, type: first.value };
  }

  if (equalityMatchers.has(matcher)) {
    return typeofClaim(actual, first);
  }

  return matcher === "toHaveProperty" ? { kind: "property", value: actual } : null;
}

function editProof(sourceCode: SourceCode, claim: Claim) {
  switch (claim.kind) {
    case "present":
      return importedValue(sourceCode, claim.value);

    case "type":
      return claim.type === "function" || importedValue(sourceCode, claim.value);

    case "property":
      return importKind(sourceCode, claim.value) === "namespace";

    default: {
      const _exhaustive: never = claim;

      return _exhaustive;
    }
  }
}

export const noEditProofAssertions = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Assert behaviour instead of proving that an import exists or that a value is a function.",
    },
    schema: [],
    messages: {
      editProof:
        "This assertion only proves that an import exists or that a value is a function. Call it and assert the behaviour it provides.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;

    return {
      CallExpression(node) {
        const claim = expectClaim(sourceCode, node) ?? ubqClaim(sourceCode, node);

        if (claim && editProof(sourceCode, claim)) {
          context.report({ node, messageId: "editProof" });
        }
      },
    };
  },
});
