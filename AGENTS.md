# Serenitea

- Keep this prototype static, local-first, and usable without a network. Keep IndexedDB writes in the data access module.
- Preserve installed data across app updates. Build from relative URLs and test the generated service worker under a subpath.
- Run `npm test`, `npm run build`, and `npm run test:e2e` when changing production behavior. The README contains the physical iPad checks.
