// The site's English text. ka.js holds the same keys in Georgian.
// Screens and sites have their English in src/data/, so `figures` and `sites`
// are empty here.
export default {
  lang: "en",
  nav: {
    label: "Main",
    name: "Giorgi Samushia",
    work: "Work",
    sites: "Sites",
    background: "Background",
    contact: "Contact",
    skin: "Color skin",
    screen: "Screen",
    paper: "Paper",
  },
  skip: "Skip to content",
  pager: "More work",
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

  figures: {},
  sites: {},
};
