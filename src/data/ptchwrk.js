// Ptchwrk's screens, shared by the index (Work) and /work/ptchwrk/.
// `lead` runs full width; `screens` follow a job through the studio in order
// and fill a two-column grid, so keep their number even.
// Every capture comes from a separate copy of Ptchwrk with invented data.
export const lead = {
  kind: "cutout",
  image: "ptchwrk-cutout",
  title: "Mockups",
  alt: "From Ptchwrk's mockup editor: a round orange, cream and navy badge 240 mm wide on the chest of a grey t-shirt, inside a dashed sewing field, beside the panels for size, measurements, layers and zoom.",
  caption: "Artwork placed at its real size inside the garment's sewing field, the area the machine can actually stitch.",
};

export const screens = [
  {
    image: "ptchwrk-thread-match",
    title: "Artwork and thread",
    alt: "Ptchwrk's artwork page: a round orange, cream, green and navy badge beside a table of its four colors, each with its hex value, nearest Pantone, nearest PolyNeon thread and spools in stock.",
    caption: "Every color found in the artwork, its nearest Pantone, the nearest Madeira thread and how many spools are left.",
  },
  {
    image: "ptchwrk-inventory",
    title: "Thread inventory",
    alt: "Ptchwrk's thread inventory: totals for colors and spools above a storage grid of colored cells, one per thread, with some cells marked 0.",
    caption: "A thread wall as a grid, one cell for each color. Cells marked 0 are out of stock.",
  },
  {
    image: "ptchwrk-quote",
    title: "Quotes",
    alt: "Ptchwrk's quote editor: two t-shirt line items with sizes and prices, two badge imprints with placement and thread colors, and a panel with the fee, tax and total due.",
    caption: "Line items with sizes, imprints with placement and thread colors, fees, tax, totals.",
  },
  {
    image: "ptchwrk-invoice",
    title: "Invoices",
    alt: "A Ptchwrk invoice as the customer sees it: customer details, line items, imprints, a digitizing fee, the total, and a Download PDF button.",
    caption: "The customer's view, opened from a link, with a downloadable PDF.",
  },
  {
    image: "ptchwrk-analyzer",
    title: "Imprint analyzer",
    alt: "Ptchwrk's imprint analyzer: two badge designs at 108 pieces each, with stitches, machines, runtime, spools, bobbins and cost, above their combined totals.",
    caption: "Stitch counts, read from a tech pack PDF or typed in, turned into machine time, thread, bobbins and cost for the run.",
  },
  {
    image: "ptchwrk-scheduler",
    title: "Scheduler",
    alt: "Ptchwrk's scheduler: five stations as rows on a timeline of one day, with jobs as green blocks and each station's booked hours.",
    caption: "One timeline per station. An admin places the jobs; the server refuses one when every machine at that station is already taken.",
  },
];
