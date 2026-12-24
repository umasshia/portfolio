# giorgisamu.info

My portfolio. A static site built with Astro and served by Cloudflare Workers static assets.

```bash
npm install
npm run dev      # local server
npm run build    # writes dist/, and fails if a page breaks the CSP in public/_headers
```

- `src/pages/`: the home page, `/work/ptchwrk/` and `/work/sites/`, each in English and, under `/ka/`, in Georgian; the 404 page is English only
- `src/i18n/`: the text of those pages, one file per language with the same keys; a change to one usually needs the other
- `src/data/sites.js`: TUFF, the last entry under Work, and two entries that are hidden
- `src/styles/global.css`: the one stylesheet, with both color skins

Cloudflare builds and publishes each push to the `redesign` branch.
