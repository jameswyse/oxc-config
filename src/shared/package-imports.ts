import { nearestPackageDirectory, objectFields, readPackageManifest } from "./package-manifest.ts";
import { selectedSubpathKey, wildcardParts } from "./package-subpaths.ts";

const esmImportConditions = new Set(["node", "import", "module-sync", "default"]);

function selectedTarget(target: unknown): string | undefined {
  if (typeof target === "string") {
    return target;
  }

  if (Array.isArray(target)) {
    return selectedTarget(target[0]);
  }

  const conditions = objectFields(target);
  const condition = [...(conditions?.keys() ?? [])].find((name) => esmImportConditions.has(name));

  return condition === undefined ? undefined : selectedTarget(conditions?.get(condition));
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

  return target?.startsWith("./") === true
    ? target.split("*").join(wildcardMatch(key, specifier))
    : undefined;
}
