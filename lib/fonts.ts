import { Geist_Mono, Source_Sans_3, Source_Serif_4 } from "next/font/google";

// Formal typefaces (spec section 2.1): a serif for headings, a sans-serif for reading. `subsets` only says what every page
// fetches before it shows anything, so it is kept to the reading font's basic letters. The browser fetches the rest when the
// page uses it, Latin Extended included, for names such as Chókwè and Ọlá.
const sans = Source_Sans_3({ variable: "--font-source-sans", subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", preload: false });
// Only for real code and typed formulas; names, IDs and codes use the reading font.
const mono = Geist_Mono({ variable: "--font-geist-mono", preload: false });

/** Goes on <html>, in the root layout and in the page shown when that layout fails. */
export const fontVariables = `${sans.variable} ${serif.variable} ${mono.variable}`;
