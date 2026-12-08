import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

export function nearestPackageDirectory(directory: string): string | undefined {
  for (let current = directory; ; current = dirname(current)) {
    if (existsSync(join(current, "package.json"))) {
      return current;
    }

    if (dirname(current) === current) {
      return undefined;
    }
  }
}

type ManifestFields = ReadonlyMap<string, unknown> | undefined;

type CachedManifest = { mtimeMs: number; size: number; fields: ManifestFields };

const manifests = new Map<string, CachedManifest>();

function parsedManifest(path: string) {
  try {
    const manifest: unknown = JSON.parse(readFileSync(path, "utf8"));

    return manifest;
  } catch {
    return undefined;
  }
}

export function objectFields(value: unknown): ManifestFields {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? new Map(Object.entries(value))
    : undefined;
}

function manifestFields(path: string) {
  return objectFields(parsedManifest(path));
}

export function readPackageManifest(directory: string): ManifestFields {
  const path = join(directory, "package.json");
  const stats = statSync(path, { throwIfNoEntry: false });

  if (stats === undefined) {
    manifests.delete(path);

    return undefined;
  }

  const cached = manifests.get(path);

  if (cached?.mtimeMs === stats.mtimeMs && cached.size === stats.size) {
    return cached.fields;
  }

  const fields = manifestFields(path);

  manifests.set(path, { mtimeMs: stats.mtimeMs, size: stats.size, fields });

  return fields;
}
