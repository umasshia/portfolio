// The site's English text. ka.js holds the same keys in Georgian.
// Screens and sites have their English in src/data/, so `figures` and `sites`
// are empty here.
export default {
  lang: "en",
  nav: {
    label: "Main",
    name: "Giorgi Samushia",
    work: "Work",
    background: "Background",
    contact: "Contact",
    skin: "Color skin",
    screen: "Screen",
    paper: "Paper",
  },
  skip: "Skip to content",
  pager: "More work",
  crumb: "Breadcrumb",
  back: "Back to work",
  footer: "Built with Astro.",
  previewAlt: "Giorgi Samushia. Full-stack developer.",
  inEnglish: "",

  title: "Giorgi Samushia",
  description: "Giorgi Samushia, full-stack developer in New York. MEng Computer Science at Cornell Tech. Ptchwrk, an embroidery studio platform, and TUFF, an online store for a fightwear brand.",
  intro: "Full-stack developer. MEng Computer Science at Cornell Tech, New York.",

  index: { label: "On this page", name: "Name", year: "Year", what: "What it is", where: "Where" },
  rows: {
    ptchwrk: "Embroidery studio platform",
    akvar: "Two boxes for talking",
    akvarWhere: "Class project",
    background: "School and work history",
    contact: "Email, LinkedIn, GitHub",
  },

  ptchwrk: {
    text: [
      "Built for a Brooklyn embroidery studio. A customer's artwork comes in as a file; Ptchwrk pulls out its colors, matches each one to a real Madeira thread, and shows the design at real size on the actual garment.",
      "Around that sit a product catalog with calibrated print areas, customer records, box labels for shipping, and a public swatchbook for looking up threads.",
      "Built alone, 2026 to now. React and Vite on Vercel, Flask and SQLite on AWS Lightsail, Cloudflare R2 for files and backups. The color work uses no color library: k-means to find the palette, CIEDE2000 to match it against Pantone and Madeira thread.",
    ],
    more: "How it is built, and why",
  },
  akvar: {
    text: [
      "Two small boxes that let two people say something to each other quickly, but only go live when both are there. The name means \"I'm here\" in Georgian.",
      "Each box notices when someone is near it. When you are both at yours, both rings light up: hold the button, talk, let go, and it plays on the other box. When one of you leaves, the lights go out one by one. A message sent after that waits, and plays when they come back.",
      "Solo final project for Interactive Device Design at Cornell Tech, fall 2026. Two Raspberry Pis, distance sensors, LED rings, Python and MQTT, in laser-cut cardboard.",
    ],
    more: "Write-up and video",
    blue: "Hold to talk into the blue box",
    red: "Hold to talk into the red box",
    hint: "hold to talk",
    alt: "One of the two Akvar boxes: white cardboard with a round window, a sensor below it, a speaker in the side and a button on top.",
    caption: "Hold a button, say something, let go.",
    // What scripts/akvar.js writes into the caption.
    say: {
      missed: "I didn't catch that. Hold the button while you talk.",
      arrived: "There it is.",
      mic: "The box needs your microphone to do that. Your voice never leaves this page.",
      ready: "Ready. Now hold the button and talk.",
      listening: "Listening. Let go to send it across.",
    },
    // The red box that turns and opens.
    turn: {
      label: "The red box, turning",
      front: "Front",
      side: "Side",
      back: "Back",
      alt: "The red box from the front: a round window, a sensor below it and a red button on the lid.",
      open: "See inside",
      close: "Close it",
      caption: "Click and turn it.",
    },
  },
  kit: {
    "rashguard-black-camo": "Black rashguard with camo panels and the TUFF logo",
    "shorts-black-camo": "Black shorts with camo logos",
    "rashguard-grey-pink": "Grey rashguard with pink logos",
    "shorts-grey-pink": "Grey shorts with pink logos",
  },
  background: [
    { dates: "2026 to 2027", org: "Cornell Tech", rest: ". MEng Computer Science." },
    { dates: "2024 to 2026", org: "Democracy at Work", rest: ", a nonprofit media organization. Chief Technology Officer." },
    { dates: "2023 to 2024", org: "Democracy at Work", rest: ". Creative Technology Specialist." },
    { dates: "to 2023", org: "Manhattan University", rest: ". Tutor and research scholar. BS Computer Science, 2023, Magna Cum Laude, Phi Beta Kappa." },
  ],
  email: "Email me",

  // The Ptchwrk case study, /work/ptchwrk/.
  caseStudy: {
    title: "Ptchwrk, Giorgi Samushia",
    description: "A tool an embroidery studio uses to place artwork on garments, match colors to real thread, track thread stock and print box labels. It also builds quotes and invoices.",
    meta: [
      { key: "Year", value: "2026 to now" },
      { key: "Role", value: "Built alone" },
      { key: "For", value: "An embroidery studio in Brooklyn" },
      { key: "Live", value: "ptchwrk.xyz", href: "https://ptchwrk.xyz" },
      { key: "Code", value: "Private" },
    ],
    what: {
      heading: "What it is",
      text: [
        "Ptchwrk is built for an embroidery studio in Brooklyn. When I started, the studio quoted in Printavo, took requests through a JotForm, and matched thread colors against a color card. A customer's artwork comes in as a file, and the tool pulls out the colors in it, matches each one to a real Madeira thread, and shows how the design sits on a specific shirt or cap. From there the design can go into a quote with sizes, placements and thread colors, then an invoice the customer opens from a link. The studio still does most of its quoting in Printavo, and a quote built in Ptchwrk can be pushed there. The artwork page, the thread inventory and the swatchbook also open without an account.",
        "I built it alone, starting in February 2026, and the studio has been using it since early 2026. Today it uses the artwork and mockup tools, the thread inventory and the box labels. The scheduler is still in the works. It is one person's full product: the color science, the editor, the quoting, the scheduling, the deployment and the backups.",
      ],
    },
    demo: {
      heading: "Try it",
      text: "Drop in a picture, or choose one. Its colors are matched to the nearest Madeira threads and it is sewn here, one thread at a time. The match is approximate, because a screen can't show thread exactly. Nothing is uploaded; it runs in your browser.",
      sew: "Sew it",
      choose: "Choose a picture",
      finish: "Finish",
      again: "Sew again",
      table: "Nearest PolyNeon threads, approximate",
      columns: ["Picture", "Thread", "Difference, 0 is exact"],
      // On the home page, under the patch: at rest, and with the thread being sewn.
      near: "Nearest Madeira threads, approximate.",
      now: "Thread {thread}, approximate.",
      full: "The full thread table",
      // Said by the script. {n} is a number.
      unreadable: "That file could not be read as a picture. Try a PNG or JPEG.",
      tooBig: "That file is over 25 MB. Try a smaller one.",
      empty: "There is nothing to sew in that picture.",
      done: "Done. Threads: {n}.",
      alt: "A round badge: a navy ring, a cream ring, and an orange disc with a cream star and a green bar.",
      own: "Your picture, sewn in thread.",
    },
    built: {
      heading: "How it is built",
      text: "The front end is React on Vercel. The API is Flask with SQLite, on one AWS Lightsail box. Files and a running copy of the databases go to Cloudflare R2.",
      decisions: [
        {
          title: "Real size from a photo",
          text: "A product photo has no scale. An admin clicks two points on it and types the real distance between them, and from then on artwork on that photo is placed in real measurements.",
        },
        {
          title: "The back of a cap",
          text: "The opening at the back of a cap can't be sewn, so the sewing field there is an arch. The first version of the math only worked for shapes without a notch. Now artwork slides along the edge of the opening and can't be dropped across it.",
        },
        {
          title: "Fewer colors than the file has",
          text: "Soft edges turn one color into many shades. The tool groups the shades by hue, keeps the most common one in each group, and drops any that are still close to one it kept. An SVG skips this, because its colors are written in the file.",
        },
      ],
    },
    screens: "Screens",
    next: "Next: TUFF",
  },
  // TUFF's page, /work/sites/.
  sitesPage: {
    title: "TUFF, Giorgi Samushia",
    intro: "The online store I built for TUFF, a fightwear brand.",
    next: "Next: Ptchwrk",
  },

  figures: {},
  sites: {},
};
