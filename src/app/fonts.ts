import localFont from "next/font/local";

// Google Fonts' own files (SIL Open Font License, see fonts/*-OFL.txt), stored here so builds
// don't depend on Google answering. Weights stay separate, as Google serves them: a single
// variable range would change how in-between weights such as semibold look.
//
// The *Ext fonts hold accents outside the basic Latin files (ō, Ż, ň in bottle names). Their
// unicode-range keeps browsers from downloading them until a page needs one, and globals.css
// puts them first because the main font's system fallback would otherwise supply those letters.
// next/font needs literal values, so the range is repeated.

const display = localFont({
  src: [
    { path: "./fonts/cormorant-garamond-latin.woff2", weight: "500" },
    { path: "./fonts/cormorant-garamond-latin.woff2", weight: "600" },
    { path: "./fonts/cormorant-garamond-latin.woff2", weight: "700" },
  ],
  adjustFontFallback: "Times New Roman",
  variable: "--font-display-latin",
});

const body = localFont({
  src: [
    { path: "./fonts/dm-sans-latin.woff2", weight: "400" },
    { path: "./fonts/dm-sans-latin.woff2", weight: "500" },
    { path: "./fonts/dm-sans-latin.woff2", weight: "700" },
  ],
  variable: "--font-body-latin",
});

const mono = localFont({
  src: [
    { path: "./fonts/space-mono-400-latin.woff2", weight: "400" },
    { path: "./fonts/space-mono-700-latin.woff2", weight: "700" },
  ],
  variable: "--font-mono-latin",
});

const displayExt = localFont({
  src: [
    { path: "./fonts/cormorant-garamond-latin-ext.woff2", weight: "500" },
    { path: "./fonts/cormorant-garamond-latin-ext.woff2", weight: "600" },
    { path: "./fonts/cormorant-garamond-latin-ext.woff2", weight: "700" },
  ],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
  adjustFontFallback: false,
  preload: false,
  variable: "--font-display-ext",
});

const bodyExt = localFont({
  src: [
    { path: "./fonts/dm-sans-latin-ext.woff2", weight: "400" },
    { path: "./fonts/dm-sans-latin-ext.woff2", weight: "500" },
    { path: "./fonts/dm-sans-latin-ext.woff2", weight: "700" },
  ],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
  adjustFontFallback: false,
  preload: false,
  variable: "--font-body-ext",
});

const monoExt = localFont({
  src: [
    { path: "./fonts/space-mono-400-latin-ext.woff2", weight: "400" },
    { path: "./fonts/space-mono-700-latin-ext.woff2", weight: "700" },
  ],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
  adjustFontFallback: false,
  preload: false,
  variable: "--font-mono-ext",
});

export const fontVariables = [display, body, mono, displayExt, bodyExt, monoExt].map(font => font.variable).join(" ");
