// PostToolUse hook for Edit and Write: formats the file Claude just changed with
// Prettier, so `npm run format:check` does not fail later. Files outside the
// project, ignored by .gitignore or .prettierignore, or unknown to Prettier are left alone.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import * as prettier from "prettier";

/** The edited file's path from the JSON Claude Code sends the hook on stdin. */
export function filePathFromHookInput(raw: string): string | null {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) return null;
  const toolInput = "tool_input" in parsed ? parsed.tool_input : undefined;
  if (typeof toolInput !== "object" || toolInput === null) return null;
  const filePath = "file_path" in toolInput ? toolInput.file_path : undefined;
  return typeof filePath === "string" ? filePath : null;
}

/** Formats the file in place; returns true when its content changed. */
export async function formatFile(
  filePath: string,
  projectDir: string,
): Promise<boolean> {
  const relative = path.relative(projectDir, filePath);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative))
    return false;

  const info = await prettier.getFileInfo(filePath, {
    ignorePath: [
      path.join(projectDir, ".gitignore"),
      path.join(projectDir, ".prettierignore"),
    ],
  });
  if (info.ignored || info.inferredParser === null) return false;

  const source = await readFile(filePath, "utf8");
  const options = await prettier.resolveConfig(filePath, {
    editorconfig: true,
  });
  const formatted = await prettier.format(source, {
    ...options,
    filepath: filePath,
  });
  if (formatted === source) return false;
  await writeFile(filePath, formatted);
  return true;
}

if (import.meta.main) {
  let raw = "";
  for await (const chunk of process.stdin) raw += String(chunk);
  const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const filePath = filePathFromHookInput(raw);
  if (filePath !== null) {
    await formatFile(path.resolve(projectDir, filePath), projectDir);
  }
}
