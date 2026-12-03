import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { filePathFromHookInput, formatFile } from "./format-file.ts";

async function withProject(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "format-file-"));
  try {
    await writeFile(path.join(dir, ".prettierignore"), "ignored.ts\n");
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("formats a file inside the project", () =>
  withProject(async (dir) => {
    const file = path.join(dir, "a.ts");
    await writeFile(file, "const x = {a:1}\n");
    assert.equal(await formatFile(file, dir), true);
    assert.equal(await readFile(file, "utf8"), "const x = { a: 1 };\n");
    assert.equal(await formatFile(file, dir), false); // already formatted
  }));

test("leaves ignored, unknown and outside files alone", () =>
  withProject(async (dir) => {
    const ignored = path.join(dir, "ignored.ts");
    await writeFile(ignored, "const x = {a:1}\n");
    assert.equal(await formatFile(ignored, dir), false);
    assert.equal(await readFile(ignored, "utf8"), "const x = {a:1}\n");

    const unknown = path.join(dir, "notes.xyz");
    await writeFile(unknown, "a   b\n");
    assert.equal(await formatFile(unknown, dir), false);

    assert.equal(
      await formatFile(path.join(dir, "..", "elsewhere.ts"), dir),
      false,
    );
  }));

test("filePathFromHookInput reads tool_input.file_path", () => {
  assert.equal(
    filePathFromHookInput('{"tool_input":{"file_path":"a.ts"}}'),
    "a.ts",
  );
  assert.equal(filePathFromHookInput('{"tool_input":{"command":"ls"}}'), null);
  assert.equal(filePathFromHookInput("{}"), null);
});
