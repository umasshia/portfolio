# giorgisamu.info

My portfolio. A static site built with Astro and served by Cloudflare Workers static assets.

```bash
npm install
npm run dev      # local server
npm run build    # writes dist/, and fails if a page breaks the CSP in public/_headers
```

- `src/pages/`: the home page, `/work/ptchwrk/`, `/work/sites/` and the 404 page
- `src/data/sites.js`: the entries under Sites
- `src/styles/global.css`: the one stylesheet, with both color skins

Cloudflare builds and publishes each push to the `redesign` branch.
