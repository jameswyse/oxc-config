import { filesFor } from "../preset.ts";

import type { FileScope, Profile } from "../preset.ts";

const oracleFiles = ["**/*oracle*.{ts,tsx,js,jsx,mjs}"];

export const oracles: Profile<FileScope> = (_scope, files) => [
  { files: filesFor(files, oracleFiles), rules: { "wyse/no-comments": "off" } },
];

oracles.testFiles = (files) => filesFor(files, oracleFiles);
