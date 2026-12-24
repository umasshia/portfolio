// The sites, shared by the home page (index row, Work) and /work/sites/.
// `summary` is the index row's "What it is"; `line` the one-line description;
// `stack` is read from each site's repo.
// `hidden` keeps an entry's text here but off every page. Its images are not in
// public/ either, so restore those from git (e6208f5) before removing the flag.
// It also needs a page of its own first: /work/sites/ shows TUFF alone, and the
// home page links every entry there.
const all = [
  {
    name: "TUFF",
    anchor: "tuff",
    year: "2026",
    summary: "Fightwear store",
    alt: "TUFF's shop page: the tuff logo above a row of rashguards and shorts in grey and pink and in black and camo, each with its name and price.",
    line: "Online store for a fightwear brand, open since November 2026.",
    stack: "React and Vite on Cloudflare Workers, with D1 for stock, orders and discount codes, and Stripe for checkout. The team manages orders in a separate private dashboard.",
    href: "https://itsatuff.world",
    text: "itsatuff.world",
  },
  {
    hidden: true,
    name: "The Bushwick",
    anchor: "the-bushwick",
    year: "2026",
    summary: "Dispensary website, Bushwick",
    alt: "The Bushwick homepage: the graffiti-style title The Bushwick Dispensary and an Order Now button over a video still of an L train pulling into Halsey Street station.",
    line: "Site for a dispensary in Bushwick, with online ordering.",
    stack: "Next.js 16 on Cloudflare Workers, with a live menu from the store's Flowhub point of sale and pickup and delivery orders sent to Flowhub.",
    href: "https://thebushwicknyc.com",
    text: "thebushwicknyc.com",
  },
  {
    hidden: true,
    name: "Hudson Haze",
    anchor: "hudson-haze",
    year: "2026",
    summary: "Dispensary site, East New York",
    alt: "Hudson Haze homepage: the Hudson Haze Cannabis logo on black, with Shop Menu and Visit Us buttons.",
    line: "Site for a dispensary in East New York, with a menu and ordering through Dutchie.",
    stack: "Next.js 16 on Cloudflare Workers, with ordering through Dutchie's embedded menu and a direct Dutchie link when the embed is blocked.",
    href: "https://hudsonhaze.com",
    text: "hudsonhaze.com",
  },
];

export const sites = all.filter((site) => !site.hidden);
