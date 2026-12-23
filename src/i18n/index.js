// Which text and which address belong to a language. English pages sit at the
// root; every other language has the same pages under its own prefix.
import { sites } from "../data/sites.js";
import en from "./en.js";
import ka from "./ka.js";

const catalogs = { en, ka };

/** @param {"en" | "ka"} lang */
export const textIn = (lang) => catalogs[lang];

/** The address of an English path, such as "/work/sites/", in a language.
 * @param {"en" | "ka"} lang
 * @param {string} path */
export const pathIn = (lang, path) => (lang === "en" ? path : `/${lang}${path}`);

// Screens and sites have their English in src/data/; a catalog overrides it.
export const figureIn = (t, figure) => ({ ...figure, ...t.figures[figure.image] });
export const sitesIn = (t) => sites.map((site) => ({ ...site, ...t.sites[site.anchor] }));
