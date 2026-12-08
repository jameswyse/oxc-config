export function wildcardParts(pattern: string) {
  const star = pattern.indexOf("*");

  return star === -1 || star !== pattern.lastIndexOf("*")
    ? undefined
    : { prefix: pattern.slice(0, star), suffix: pattern.slice(star + 1) };
}

export function selectedSubpathKey(keys: readonly string[], subpath: string) {
  if (keys.includes(subpath)) {
    return subpath;
  }

  return keys
    .filter((key) => {
      const parts = wildcardParts(key);

      return (
        parts !== undefined &&
        subpath.length >= key.length &&
        subpath.startsWith(parts.prefix) &&
        subpath.endsWith(parts.suffix)
      );
    })
    .toSorted((left, right) => right.indexOf("*") - left.indexOf("*") || right.length - left.length)
    .at(0);
}
