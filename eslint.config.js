import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "node_modules/", ".claude/worktrees/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat["recommended-latest"],
  // Plain Node scripts (no TypeScript): tell ESLint about Node globals.
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: { process: "readonly", console: "readonly", URL: "readonly" },
    },
  },
  // The two pages share only src/web/data/ (and src/shared/): neither may import the
  // other, so each can change its look and logic freely.
  {
    files: ["src/web/main/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ group: ["**/lite/*"], message: pagesMessage("lite") }],
        },
      ],
    },
  },
  {
    files: ["src/web/lite/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/main/*"], message: pagesMessage("main") }] },
      ],
    },
  },
  // The shared data must not lean on either page, or one page would depend on the other
  // through it.
  {
    files: ["src/web/data/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/main/*", "**/lite/*"],
              message:
                "src/web/data/ is shared by both pages: it must not import from either.",
            },
          ],
        },
      ],
    },
  },
  prettier,
);

function pagesMessage(other) {
  return `The pages are separate: do not import from src/web/${other}/. Move what both need to src/web/data/.`;
}
