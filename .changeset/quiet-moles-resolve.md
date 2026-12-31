---
"@softistx/captcha": patch
"@softistx/captcha-redis": patch
---

The type declarations now resolve under `moduleResolution: "nodenext"`: their relative imports carry the `.js` extension, so names are no longer missing and `skipLibCheck: false` passes. The JavaScript is unchanged. The packages no longer ship declaration maps (`.d.ts.map`).
