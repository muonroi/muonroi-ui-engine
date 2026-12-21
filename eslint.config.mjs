// @ts-check
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/**
 * Anti-god-object guardrails (single-responsibility enforcement):
 *  - max-lines:             no source file over 1000 lines
 *  - max-lines-per-function: no function over 300 lines
 *  - complexity:            warn above 20 (signal to split, not a hard gate)
 *
 * Test files get the same limits at "warn" level: a long spec is usually a
 * table of cases rather than a god object, but the warning keeps pressure on
 * splitting suites by feature. Generated output (dist/, *.d.ts) is ignored.
 */
const sizeRules = (level) => ({
  "max-lines": [level, { max: 1000, skipBlankLines: true, skipComments: true }],
  "max-lines-per-function": [
    level,
    { max: 300, skipBlankLines: true, skipComments: true, IIFEs: true },
  ],
  complexity: ["warn", 20],
});

export default tseslint.config(
  {
    ignores: ["**/node_modules/**", "**/dist/**", "**/*.d.ts", "**/coverage/**"],
  },
  {
    files: ["packages/*/src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    // Registered (no rules enabled) so existing react-hooks disable
    // comments in the codebase resolve instead of erroring as unknown.
    plugins: { "react-hooks": reactHooks },
    rules: sizeRules("error"),
  },
  {
    // Tests: same limits, warn-only (see header comment).
    files: [
      "packages/*/tests/**/*.{ts,tsx}",
      "packages/*/src/**/*.{spec,test}.{ts,tsx}",
    ],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: sizeRules("warn"),
  },
);
