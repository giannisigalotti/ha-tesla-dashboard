// Builds ../../custom_components/tesla_dashboard/frontend/3d/tesla-dashboard-3d.js from car3d.js.
import { build } from "esbuild";

await build({
  entryPoints: [new URL("car3d.js", import.meta.url).pathname],
  outfile: new URL("../../custom_components/tesla_dashboard/frontend/3d/tesla-dashboard-3d.js", import.meta.url).pathname,
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2020",
  legalComments: "none",
  banner: {
    js:
      "// Tesla Dashboard, 3D style. Built from tools/three3d (npm run build): do not edit by hand.\n" +
      "// Includes three.js (https://threejs.org), MIT licence, Copyright 2010-2024 three.js authors. See LICENSES.md.",
  },
});
