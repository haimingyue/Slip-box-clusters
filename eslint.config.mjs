import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "build.cjs", "preview.cjs", "stress.cjs", "test.cjs", "scripts/**"]),
  ...obsidianmd.configs.recommended,
  {
    files: ["src/**/*.js", "main.js"],
    languageOptions: {
      globals: {module:"writable",exports:"writable"},
      parserOptions: {projectService: true},
    },
    rules: {...obsidianmd.ruleConfigs.recommendedTypeChecked},
  },
]);
