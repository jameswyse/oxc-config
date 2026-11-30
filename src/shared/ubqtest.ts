import {
  importedBinding,
  staticPropertyName,
  ubqModule,
  unwrapExpression,
  variableFor,
} from "./index.ts";
import { resolveProperty } from "./object-properties.ts";

import type { ESTree, Reference, SourceCode } from "@oxlint/plugins";

export const ubqBrowserModule = `${ubqModule}/browser`;

export type UbqAssertion = {
  readonly method: string | null;
  readonly arguments: readonly ESTree.Argument[];
};

export function ubqFunction(sourceCode: SourceCode, node: ESTree.Node): string | null {
  const binding = importedBinding(sourceCode, node);

  return binding?.source === ubqModule ? binding.name : null;
}

export function ubqAssertion(
  sourceCode: SourceCode,
  call: ESTree.CallExpression,
): UbqAssertion | null {
  const callee = unwrapExpression(call.callee);

  if (ubqFunction(sourceCode, callee) === "assert") {
    return { method: null, arguments: call.arguments };
  }

  const method = callee.type === "MemberExpression" ? staticPropertyName(callee) : null;

  return callee.type === "MemberExpression" &&
    method !== null &&
    ubqFunction(sourceCode, callee.object) === "assert"
    ? { method, arguments: call.arguments }
    : null;
}

export function isUbqSpyResults(sourceCode: SourceCode, call: ESTree.CallExpression): boolean {
  const callee = unwrapExpression(call.callee);

  return (
    callee.type === "MemberExpression" &&
    staticPropertyName(callee) === "results" &&
    ubqFunction(sourceCode, callee.object) === "spy"
  );
}

export function isUbqSpy(sourceCode: SourceCode, node: ESTree.Node): boolean {
  const value = unwrapExpression(node);

  if (value.type !== "CallExpression") {
    return false;
  }

  const name = ubqFunction(sourceCode, value.callee);

  return name === "spy" || name === "spyOn" || isUbqSpyResults(sourceCode, value);
}

function writtenValue(reference: Reference) {
  const target = reference.identifier;
  const parent = target.parent;

  if (parent.type === "VariableDeclarator" && parent.id === target) {
    return parent.init;
  }

  return parent.type === "AssignmentExpression" && parent.operator === "=" && parent.left === target
    ? parent.right
    : null;
}

function propertyValue(sourceCode: SourceCode, node: ESTree.Node): ESTree.Node | null {
  const value = unwrapExpression(node);

  if (value.type !== "MemberExpression") {
    return value;
  }

  const key = staticPropertyName(value);
  const object = propertyValue(sourceCode, value.object);

  const property =
    key === null || object === null ? null : resolveProperty(sourceCode, object, key);

  return property?.kind === "known" ? property.value : null;
}

function spyValue(sourceCode: SourceCode, node: ESTree.Node, seen: Set<ESTree.Node>): boolean {
  const value = propertyValue(sourceCode, node);

  if (value === null || seen.has(value)) {
    return false;
  }

  seen.add(value);

  const variable = variableFor(sourceCode, value);

  if (variable === null) {
    return isUbqSpy(sourceCode, value);
  }

  const writes = variable.references.filter((reference) => reference.isWrite());

  return (
    writes.length > 0 &&
    writes.every((reference) => {
      const written = writtenValue(reference);

      return written !== null && spyValue(sourceCode, written, new Set(seen));
    })
  );
}

export function isUbqSpyValue(sourceCode: SourceCode, node: ESTree.Node): boolean {
  return spyValue(sourceCode, node, new Set());
}
