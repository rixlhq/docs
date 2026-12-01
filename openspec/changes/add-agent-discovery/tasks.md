## 1. Agent discovery

- [x] 1.1 llms.txt index per language and at the root. Evidence: `src/lib/__tests__/llms-index.test.ts` passes (9 tests); dropping `.md` from links or the H1 fails 5 of them. `vp run build` writes `dist/client/llms.txt` and `dist/client/en/llms.txt`, identical, with 332 links that all resolve to built files.
- [x] 1.2 Root llms-full.txt. Evidence: `scripts/lib/__tests__/prerender-pages.test.ts` lists `/llms-full.txt`; `cmp dist/client/llms-full.txt dist/client/en/llms-full.txt` is silent.
- [x] 1.3 ARD manifest. Evidence: `public/.well-known/ard.json` validates against the `ArdManifest` schema with ajv; it is copied to `dist/client/.well-known/ard.json`.
- [x] 1.4 Absolute OG image URLs. Evidence: `dist/client/en/home.html` has `og:image` `https://developers.rixl.com/en/og/home/image.png`.
- [ ] 1.5 Lighthouse Agentic Browsing passes on a preview deploy. Owner runs it after the push.
