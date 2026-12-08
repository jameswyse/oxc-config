import { dirname, join } from "node:path";

import { defineRule } from "@oxlint/plugins";

import {
  apiReference,
  childNodes,
  isFunctionNode,
  ownReturns,
  projectPath,
  propertyName,
  unwrapExpression,
  variableFor,
} from "../shared/index.ts";
import { packageImportTarget } from "../shared/package-imports.ts";
import { ubqAssertion } from "../shared/ubqtest.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

type Comparison = {
  readonly subjects: readonly ESTree.Node[];
  readonly expected: readonly ESTree.Argument[];
};

const comparisonMatchers = new Set([
  "toBe",
  "toEqual",
  "toStrictEqual",
  "toMatchObject",
  "toContain",
  "toContainEqual",
  "toMatch",
  "toHaveProperty",
  "toBeCloseTo",
]);

const ubqComparisonMethods = new Set([
  "equal",
  "deepEqual",
  "match",
  "matchOnly",
  "contains",
  "close",
  "eventually",
]);

const testSupport =
  /(?:^|[/.])(?:tests?|test-utils|__tests__|e2e|testing|fixtures?|mocks?|fakes?|stubs?|builders?|factories|support|helpers?)(?:[/.]|$)/u;

const projectSpecifier = /^(?:\.{1,2}\/|@\/|~\/|#)/u;

type TestFile = { readonly directory: string; readonly projectDirectory: string };

function importedPath({ directory, projectDirectory }: TestFile, source: string) {
  if (source.startsWith(".")) {
    return join(projectDirectory, source).replaceAll("\\", "/");
  }

  return source.startsWith("#")
    ? (packageImportTarget(directory, source) ?? source.slice(1))
    : source;
}

function isProductionImport(sourceCode: SourceCode, file: TestFile, callee: ESTree.Node) {
  const definition = variableFor(sourceCode, callee)?.defs[0];
  const declaration = definition?.parent;

  if (definition?.type !== "ImportBinding" || declaration?.type !== "ImportDeclaration") {
    return false;
  }

  const source = declaration.source.value;

  return projectSpecifier.test(source) && !testSupport.test(importedPath(file, source));
}

function calledName(sourceCode: SourceCode, file: TestFile, callee: ESTree.Node) {
  if (callee.type === "Identifier") {
    return isProductionImport(sourceCode, file, callee) ? callee.name : null;
  }

  const name = callee.type === "MemberExpression" ? propertyName(callee) : null;
  const namespace = callee.type === "MemberExpression" ? callee.object : null;

  return namespace?.type === "Identifier" &&
    name !== null &&
    variableFor(sourceCode, namespace)?.defs[0]?.node.type === "ImportNamespaceSpecifier" &&
    isProductionImport(sourceCode, file, namespace)
    ? `${namespace.name}.${name}`
    : null;
}

function constantValue(sourceCode: SourceCode, node: ESTree.Node) {
  const variable = node.type === "Identifier" ? variableFor(sourceCode, node) : null;
  const definition = variable?.defs[0];

  return variable !== null &&
    definition?.type === "Variable" &&
    definition.parent?.type === "VariableDeclaration" &&
    definition.parent.kind === "const" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.id.type === "Identifier" &&
    definition.node.init !== null
    ? { variable, value: definition.node.init }
    : null;
}

function ubqComparisonCall(sourceCode: SourceCode, call: ESTree.CallExpression) {
  const assertion = ubqAssertion(sourceCode, call);

  if (
    assertion === null ||
    assertion.method === null ||
    !ubqComparisonMethods.has(assertion.method)
  ) {
    return null;
  }

  const [actual, expected] = assertion.arguments;

  return actual === undefined || expected === undefined
    ? null
    : { method: assertion.method, actual, expected };
}

function polledReturns(sourceCode: SourceCode, node: ESTree.Node) {
  const value = unwrapExpression(node);
  const definition = variableFor(sourceCode, value)?.defs[0];
  const bound = constantValue(sourceCode, value)?.value;

  const polled =
    definition?.type === "FunctionName" ? definition.node : unwrapExpression(bound ?? value);

  return isFunctionNode(polled) ? ownReturns(polled, sourceCode.visitorKeys) : null;
}

function ubqComparison(sourceCode: SourceCode, call: ESTree.CallExpression): Comparison | null {
  const comparison = ubqComparisonCall(sourceCode, call);

  if (comparison === null) {
    return null;
  }

  const returns =
    comparison.method === "eventually" ? polledReturns(sourceCode, comparison.actual) : null;

  return { subjects: returns ?? [comparison.actual], expected: [comparison.expected] };
}

function isExpectedArgument(sourceCode: SourceCode, node: ESTree.Node) {
  const call = node.parent;

  if (call?.type !== "CallExpression") {
    return false;
  }

  return (
    (call.arguments.some((argument) => argument === node) &&
      call.callee.type === "MemberExpression" &&
      comparisonMatchers.has(propertyName(call.callee) ?? "")) ||
    ubqComparisonCall(sourceCode, call)?.expected === node
  );
}

function subjectRoots(sourceCode: SourceCode, argument: ESTree.Node) {
  const constant = constantValue(sourceCode, argument);

  return constant === null ? [argument] : [argument, constant.value];
}

function expectedRoot(sourceCode: SourceCode, argument: ESTree.Node) {
  const constant = constantValue(sourceCode, argument);

  return constant !== null &&
    constant.variable.references.every(
      (reference) => !reference.isRead() || isExpectedArgument(sourceCode, reference.identifier),
    )
    ? constant.value
    : argument;
}

function productionCalls(sourceCode: SourceCode, file: TestFile, root: ESTree.Node) {
  const names: string[] = [];
  const pending = [root];

  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const name = node.type === "CallExpression" ? calledName(sourceCode, file, node.callee) : null;

    if (name !== null) {
      names.push(name);
    }

    if (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression") {
      pending.push(...childNodes(node, sourceCode.visitorKeys));
    }
  }

  return names;
}

function positiveExpectation(sourceCode: SourceCode, node: ESTree.Node) {
  let current = node;

  while (current.type === "MemberExpression") {
    if (propertyName(current) === "not") {
      return null;
    }

    current = current.object;
  }

  return current.type === "CallExpression" &&
    apiReference(sourceCode, current.callee)?.name === "expect"
    ? current
    : null;
}

function expectComparison(sourceCode: SourceCode, node: ESTree.CallExpression): Comparison | null {
  const matcher = node.callee.type === "MemberExpression" ? propertyName(node.callee) : null;

  const expectation =
    node.callee.type === "MemberExpression" && matcher !== null && comparisonMatchers.has(matcher)
      ? positiveExpectation(sourceCode, node.callee.object)
      : null;

  return expectation === null
    ? null
    : { subjects: expectation.arguments, expected: node.arguments };
}

export const noDerivedTestExpectation = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow expected values computed by the production code under test.",
    },
    schema: [],
    messages: {
      derived:
        "The expected value calls `{{name}}` from production code, so a bug in it changes both sides and the assertion still passes. Write the expected value out, or derive it independently.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;

    const file = {
      directory: dirname(context.filename),
      projectDirectory: dirname(projectPath(context.cwd, context.filename)),
    };

    return {
      CallExpression(node) {
        const comparison = expectComparison(sourceCode, node) ?? ubqComparison(sourceCode, node);

        if (comparison === null) {
          return;
        }

        const subjectCalls = new Set(
          comparison.subjects
            .flatMap((argument) => subjectRoots(sourceCode, argument))
            .flatMap((root) => productionCalls(sourceCode, file, root)),
        );

        for (const argument of comparison.expected) {
          const name = productionCalls(sourceCode, file, expectedRoot(sourceCode, argument)).find(
            (call) => !subjectCalls.has(call),
          );

          if (name !== undefined) {
            context.report({ node: argument, messageId: "derived", data: { name } });

            return;
          }
        }
      },
    };
  },
});
