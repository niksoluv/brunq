import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "dev-dist/**",
      "build/**",
      "coverage/**",
      "*.min.js",
      "specs/**",
      ".specify/**",
      ".claude/**",
      "scripts/gen-icons.mjs",
    ],
  },
  {
    // Plain JS config files: no TS project needed.
    files: ["**/*.{js,mjs,cjs}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { "no-empty": ["error", { allowEmptyCatch: false }] },
  },
  ...tseslint.configs.recommended,
  {
    // Type-aware block: stricter rules with project-scoped parsing.
    files: ["src/**/*.ts", "src/**/*.tsx", "tests/**/*.ts", "tests/**/*.tsx"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      // Constitution principle V: failures must NEVER be swallowed silently.
      "no-empty": ["error", { allowEmptyCatch: false }],
      "@typescript-eslint/no-floating-promises": "error",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    // Design-layer import boundary (specs/002-mui-atomic-ui/contracts/
    // design-layer.md Rule 2): application code uses the library only
    // through src/design/**.
    files: ["src/**/*.ts", "src/**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@mui/*", "@emotion/*", "@fontsource/*"],
              message:
                "Design-layer contract Rule 2: import UI through src/design/index.ts; library packages are allowed only inside src/design/**.",
            },
            {
              regex: "(^|/)design/(?!index(?:\\.[jt]sx?)?$)",
              message:
                "Design-layer contract Rule 2: import only via src/design/index.ts (the single public surface).",
            },
          ],
        },
      ],
    },
  },
  {
    // Test instrumentation may probe library hooks directly, but still
    // reaches the design layer only via its public surface.
    files: ["tests/**/*.ts", "tests/**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)design/(?!index(?:\\.[jt]sx?)?$)",
              message:
                "Design-layer contract Rule 2: import only via src/design/index.ts (the single public surface).",
            },
          ],
        },
      ],
    },
  },
  {
    // The design layer itself owns every library import (contract Rule 1).
    files: ["src/design/**/*.ts", "src/design/**/*.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
);
