// Flat ESLint config for Next.js 16 + TypeScript.
// eslint-config-next v16+ exports flat configs directly — no FlatCompat needed.

import nextPlugin from "eslint-config-next";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default [
  ...nextPlugin,
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    ignores: ["node_modules/**", ".next/**", "out/**"],
  },
];
