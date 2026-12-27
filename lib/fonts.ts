import { Geist_Mono, Source_Sans_3, Source_Serif_4 } from "next/font/google";

// Formal typefaces (spec section 2.1): a serif for headings, a sans-serif for reading. Latin Extended covers names such as Chókwè and Ọlá.
const sans = Source_Sans_3({ variable: "--font-source-sans", subsets: ["latin", "latin-ext"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin", "latin-ext"] });
// Only for real code and typed formulas; names, IDs and codes use the reading font.
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

/** Goes on <html>, in the root layout and in the page shown when that layout fails. */
export const fontVariables = `${sans.variable} ${serif.variable} ${mono.variable}`;
