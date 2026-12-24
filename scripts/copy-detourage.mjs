/** Copie le moteur de calcul du détourage (onnxruntime-web) dans public/, où le navigateur va le chercher. */
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/detourage", { recursive: true });
for (const f of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"])
  copyFileSync(`node_modules/onnxruntime-web/dist/${f}`, `public/detourage/${f}`);
