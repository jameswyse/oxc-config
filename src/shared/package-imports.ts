import { nearestPackageDirectory, objectFields, readPackageManifest } from "./package-manifest.ts";
import { selectedSubpathKey, wildcardParts } from "./package-subpaths.ts";

const esmImportConditions = new Set(["node", "import", "node-addons", "module-sync", "default"]);

function selectedTarget(target: unknown): string | null | undefined {
  if (typeof target === "string" || target === null) {
    return target;
  }

  if (Array.isArray(target)) {
    return target.map(selectedTarget).find((selected) => typeof selected === "string");
  }

  for (const [condition, value] of objectFields(target) ?? []) {
    const selected = esmImportConditions.has(condition) ? selectedTarget(value) : undefined;

    if (selected !== undefined) {
      return selected;
    }
  }

  return undefined;
}

function wildcardMatch(key: string, specifier: string) {
  const parts = wildcardParts(key);

  return parts === undefined
    ? ""
    : specifier.slice(parts.prefix.length, specifier.length - parts.suffix.length);
}

function packageImports(directory: string) {
  const packageDirectory = nearestPackageDirectory(directory);

  return packageDirectory === undefined
    ? undefined
    : objectFields(readPackageManifest(packageDirectory)?.get("imports"));
}

export function packageImportTarget(directory: string, specifier: string): string | undefined {
  const imports = packageImports(directory);

  const key =
    imports === undefined ? undefined : selectedSubpathKey([...imports.keys()], specifier);

  if (imports === undefined || key === undefined) {
    return undefined;
  }

  const target = selectedTarget(imports.get(key));

  return typeof target === "string" && target.startsWith("./")
    ? target.split("*").join(wildcardMatch(key, specifier))
    : undefined;
}
