import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

import { write } from "../shared/config.test-utils.ts";
import { ruleTester } from "../shared/rule-tester.ts";
import { noDerivedTestExpectation } from "./no-derived-test-expectation.ts";

const error = { messageId: "derived" };

const subpathProject = mkdtempSync(join(tmpdir(), "no-derived-test-expectation-"));

after(() => rmSync(subpathProject, { recursive: true, force: true }));

write(
  subpathProject,
  "package.json",
  JSON.stringify({
    imports: {
      "#src/*": "./src/*",
      "#testing/*": "./testing/*",
      "#seed/*": "./tests/seed/*",
      "#database": { types: "./src/database.d.ts", default: "./tests/database.ts" },
      "#client": { node: "kleber-client", default: "./testing/client.ts" },
      "#fixtures/compute": {
        node: { require: "./testing/compute.ts" },
        default: "./src/compute.ts",
      },
      "#value": [{ browser: "./src/value.ts" }, "./testing/value.ts"],
    },
  }),
);

function test(code: string) {
  return { code, filename: "/project/src/members/activity.test.ts" };
}

function subpathTest(code: string) {
  return {
    code,
    cwd: subpathProject,
    filename: join(subpathProject, "src/kleber/client.test.ts"),
  };
}

ruleTester.run("no-derived-test-expectation", noDerivedTestExpectation, {
  valid: [
    test(
      'import { assert, test } from "ubqtest"; import { label } from "./label.ts"; test("labels", async () => { const read = () => label(input); await assert.eventually(read, label(input)); });',
    ),
    test(
      'import { assert, test } from "ubqtest"; import { label } from "./label.ts"; test("labels", async () => { await assert.eventually(() => label(input), label(input)); });',
    ),
    test(
      'import { assert, test } from "ubqtest"; import { describeActivity } from "./activity.ts"; test("describes", () => { assert.equal(describeActivity(input), "Registration failed"); });',
    ),
    test(
      'import { assert, test } from "ubqtest"; import { directory } from "./directory.ts"; test("separates", () => { assert.notEqual(result, directory("prod")); });',
    ),
    test(
      'import { assert, test } from "ubqtest"; import { move } from "./layout.ts"; test("ignores missing groups", () => { assert.deepEqual(move(move(layout, a), b), move(layout, a)); });',
    ),
    test(
      'import { assert, test } from "ubqtest"; import { label } from "./label.ts"; test("describes", () => { assert.equal(value, 1, `case ${label(input)}`); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { describeActivity } from "./activity.ts"; test("describes", () => { expect(describeActivity(input)).toBe("Registration failed"); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { buildMember } from "../testing/members.ts"; import { save } from "./activity.ts"; test("saves", () => { expect(save(input)).toEqual(buildMember()); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { directory } from "./directory.ts"; test("separates", () => { expect(directory("dev")).not.toBe(directory("prod")); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { move } from "./layout.ts"; test("ignores missing groups", () => { expect(move(move(layout, a), b)).toEqual(move(layout, a)); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { parse } from "zod-helpers"; test("parses", () => { expect(value).toEqual(parse(input)); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { sources } from "./sources.ts"; test("lists", () => { expect(keys).toEqual(sources.definitions.map(({ key }) => key)); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { git } from "../../tools/e2e/repositories.ts"; test("clones", () => { expect(git(checkout)).toBe(git(source)); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { format } from "./format.ts"; test("formats", () => { const actual = format(input); expect(actual).toBe(format(other)); });',
    ),
    test(
      'import { expect, it } from "vitest"; import { createSnapshot } from "./snapshot.ts"; it("restores", () => { const persisted = createSnapshot(form); entry.write(persisted); expect(entry.read()).toEqual(persisted); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { buildLabel } from "./user.test-utils.ts"; import { label } from "./user.ts"; test("labels", () => { expect(label(1)).toBe(buildLabel(1)); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { buildLabel } from "./user.fixture.ts"; import { label } from "./user.ts"; test("labels", () => { expect(label(1)).toBe(buildLabel(1)); });',
    ),
    test(
      'import { expect, test } from "vitest"; import { buildLabel } from "../test-utils.ts"; import { label } from "./user.ts"; test("labels", () => { expect(label(1)).toBe(buildLabel(1)); });',
    ),
    subpathTest(
      'import { assert, test } from "ubqtest"; import { testEnvironmentValue } from "#testing/globalConfig.ts"; test("reads the key", () => { assert.equal(actual, testEnvironmentValue("DMS_KLEBER_KEY")); });',
    ),
    subpathTest(
      'import { expect, test } from "vitest"; import { seededMember } from "#database"; test("loads", () => { expect(load(1)).toEqual(seededMember(1)); });',
    ),
    subpathTest(
      'import { expect, test } from "vitest"; import { seededMember } from "#seed/members.ts"; test("loads", () => { expect(load(1)).toEqual(seededMember(1)); });',
    ),
    subpathTest(
      'import { expect, test } from "vitest"; import { expectedValue } from "#value"; test("reads", () => { expect(read()).toBe(expectedValue()); });',
    ),
    subpathTest(
      'import { expect, test } from "vitest"; import { buildMember } from "#fixtures/members.ts"; test("loads", () => { expect(load(1)).toEqual(buildMember(1)); });',
    ),
  ],
  invalid: [
    {
      ...test(
        'import { assert, test } from "ubqtest"; import { label } from "./label.ts"; test("titles", async () => { await assert.eventually(() => page.title(), label(input)); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { assert, test } from "ubqtest"; import { describeActivity } from "./activity.ts"; import { meaning } from "./registration.ts"; test("describes", () => { assert.equal(describeActivity(input), meaning(code)); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { assert, test } from "ubqtest"; import { meaning } from "./registration.ts"; test("describes", () => { const expected = meaning(code); assert.deepEqual(result, expected); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { expect, test } from "vitest"; import { describeActivity } from "./activity.ts"; import { registrationErrorMeaning } from "./registration.ts"; test("describes", () => { expect(describeActivity(input).description).toBe(registrationErrorMeaning(code)); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { expect, test } from "vitest"; import { colourStyles } from "@/calendar/colours"; test("colours", () => { expect(style.backgroundColor).toBe(colourStyles("#123456").backgroundColor); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { expect, it } from "vitest"; import { backupName } from "./backup.ts"; it("lists", async () => { await expect(list()).resolves.toEqual([backupName("production", time)]); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { expect, test } from "vitest"; import { format } from "./format.ts"; import { render } from "./render.ts"; test("renders", () => { const expected = format(input); expect(render(input)).toBe(expected); });',
      ),
      errors: [error],
    },
    {
      ...test(
        'import { expect, test } from "vitest"; import * as formatter from "./format.ts"; import { render } from "./render.ts"; test("renders", () => { expect(render(input)).toBe(formatter.format(input)); });',
      ),
      errors: [error],
    },
    {
      ...subpathTest(
        'import { assert, test } from "ubqtest"; import { signRequest } from "#src/kleber/signature.ts"; test("signs", () => { assert.equal(actual, signRequest(input)); });',
      ),
      errors: [error],
    },
    {
      ...subpathTest(
        'import { expect, test } from "vitest"; import { lookupAddress } from "#client"; test("looks up", () => { expect(result).toEqual(lookupAddress(input)); });',
      ),
      errors: [error],
    },
    {
      ...subpathTest(
        'import { expect, test } from "vitest"; import { compute } from "#fixtures/compute"; test("computes", () => { expect(result).toBe(compute(input)); });',
      ),
      errors: [error],
    },
  ],
});
