import { defineRule } from "@oxlint/plugins";

import { variableFor, propertyName, apiReference, expectModules } from "../shared/index.ts";
import { ubqAssertion } from "../shared/ubqtest.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import type { UbqAssertion } from "../shared/ubqtest.ts";

type Comparison = readonly [actual: ESTree.Argument, expected: ESTree.Argument];

const equalityMatchers = new Set(["toBe", "toEqual", "toStrictEqual"]);

const ubqEqualityMethods = new Set(["equal", "notEqual", "deepEqual"]);

function isSingleArgumentList(values: readonly ESTree.Argument[]): values is [ESTree.Argument] {
  return values.length === 1;
}

function primitiveLiteral(node: ESTree.Argument) {
  if (node.type === "Literal") {
    return (
      !("regex" in node) &&
      (node.value === null || ["string", "number", "boolean", "bigint"].includes(typeof node.value))
    );
  }

  return (
    node.type === "UnaryExpression" &&
    ["+", "-"].includes(node.operator) &&
    node.argument.type === "Literal" &&
    ["number", "bigint"].includes(typeof node.argument.value)
  );
}

function expectComparison(sourceCode: SourceCode, node: ESTree.CallExpression): Comparison | null {
  if (node.callee.type !== "MemberExpression" || !isSingleArgumentList(node.arguments)) {
    return null;
  }

  const matcher = propertyName(node.callee);

  if (matcher === null || !equalityMatchers.has(matcher)) {
    return null;
  }

  let actualCall = node.callee.object;

  if (actualCall.type === "MemberExpression" && propertyName(actualCall) === "not") {
    actualCall = actualCall.object;
  }

  if (actualCall.type !== "CallExpression" || !isSingleArgumentList(actualCall.arguments)) {
    return null;
  }

  const api = apiReference(sourceCode, actualCall.callee);

  return api?.name === "expect" && expectModules.has(api.module)
    ? [actualCall.arguments[0], node.arguments[0]]
    : null;
}

function ubqComparison(assertion: UbqAssertion): Comparison | null {
  if (assertion.method === null || !ubqEqualityMethods.has(assertion.method)) {
    return null;
  }

  const [actual, expected] = assertion.arguments;

  return actual === undefined || expected === undefined ? null : [actual, expected];
}

function isTruthyLiteral(node: ESTree.Argument | undefined) {
  if (node?.type === "Literal") {
    return "regex" in node || (primitiveLiteral(node) && Boolean(node.value));
  }

  return (
    node !== undefined &&
    primitiveLiteral(node) &&
    node.type === "UnaryExpression" &&
    node.argument.type === "Literal" &&
    Boolean(node.argument.value)
  );
}

export const noVacuousTestAssertions = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Assert runtime behaviour instead of literals or a value compared with itself.",
    },
    schema: [],
    messages: {
      vacuous:
        "This assertion compares fixed values or a value with itself. Assert an independently expected runtime result.",
      literal:
        "This assertion checks a truthy literal, so it passes whatever the code does. Assert an independently expected runtime result.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;

    return {
      CallExpression(node) {
        const assertion = ubqAssertion(sourceCode, node);

        if (assertion?.method === null && isTruthyLiteral(assertion.arguments[0])) {
          context.report({ node, messageId: "literal" });

          return;
        }

        const comparison =
          expectComparison(sourceCode, node) ?? (assertion && ubqComparison(assertion));

        if (comparison === null) {
          return;
        }

        const [actual, expected] = comparison;
        const literals = primitiveLiteral(actual) && primitiveLiteral(expected);

        const sameBinding =
          actual.type === "Identifier" &&
          expected.type === "Identifier" &&
          actual.name === expected.name &&
          variableFor(sourceCode, actual) === variableFor(sourceCode, expected);

        if (literals || sameBinding) {
          context.report({ node, messageId: "vacuous" });
        }
      },
    };
  },
});
