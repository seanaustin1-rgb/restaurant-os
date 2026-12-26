/**
 * Reviewed founding years for the placemat (reviewed 2026-12-26).
 * Each year belongs to the maker named on the placemat, or the line names the
 * brand it belongs to. Leave a maker out when sources disagree or the whiskey is
 * sourced; never fill one in from a timeline keyword. Deliberately blank:
 * Buffalo Trace (1775 is when Leestown was settled), Michter's (1753 is the
 * original Pennsylvania distillery), Casa Cuervo, Tequileña, Sazerac/Seagram's.
 */
const BY_MAKER: Record<string, string> = {
  // American whiskey
  "Old Forester Distilling Co.": "1870", "Old Forester Distillery": "1870",
  "Heaven Hill": "1935", "Heaven Hill Distillery": "1935", "Bernheim Distillery": "Heaven Hill, since 1935",
  "New Riff Distilling": "2014", "Jeptha Creed Distillery": "2016", "Middle West Spirits": "2008",
  "Willett Distillery": "1936", "Widow Jane Distillery": "2012", "Lux Row Distillers": "2018",
  "WhistlePig": "2007", "WhistlePig Whiskey": "2007", "WhistlePig Farm": "2007",
  "Ironclad Distillery": "2015", "Ironclad Distillery Co.": "2015", "FEW Spirits": "2011", "ASW Distillery": "2011",
  "St. George Spirits": "1982", "St. George Spirits (blended in-house; component whiskeys sourced)": "1982",
  "Sagamore Spirit": "2013", "Sagamore Spirit Distillery": "2013", "New Liberty Distillery": "2014",
  "Jack Daniel Distillery": "1866", "MGP Distillery": "Distilling on site since 1847",
  "Woodford Reserve Distillery": "Distilling on site since 1812",
  "Wild Turkey Distillery": "1869", "Wild Turkey Distillery (Austin, Nichols & Co.)": "1869",
  "Maker's Mark Distillery": "1953", "Maker's Mark Distillery (Star Hill Farm)": "1953",
  "Angel's Envy Distillery": "Angel’s Envy, since 2010",
  "James B. Beam Distilling Co.": "Jim Beam, since 1795", "Jim Beam Distillery": "Jim Beam, since 1795",
  "Beam Suntory": "Jim Beam, since 1795", "Knob Creek / Jim Beam Clermont": "Jim Beam, since 1795",
  "Jefferson's (Castle Brands / Pernod Ricard)": "Jefferson’s, since 1997",
  "Jefferson's (McLain & Kyne / Castle Brands, Pernod Ricard)": "Jefferson’s, since 1997",
  "Barrell Craft Spirits (independent blender)": "2013", "Nearest Green Distillery": "Uncle Nearest, since 2017",
  // Scotch, Irish, Canadian, Japanese
  "The Macallan": "1824", "The Glenlivet": "1824", "Tomatin": "1897", "Tomatin Distillery": "1897", "Loch Lomond": "1964",
  "Compass Box Delicious Whisky Ltd": "2000", "Aberfeldy Distillery": "Dewar’s, since 1846",
  "William Grant & Sons": "1887", "William Grant & Sons (Glenfiddich, Balvenie & Kininvie)": "1887",
  "Johnnie Walker (multi-distillery blend)": "1820", "Hiram Walker & Sons Distillery": "1858",
  "Gimli Distillery": "Crown Royal, since 1939", "Belfast Distillery Company": "McConnell’s, founded 1776",
  "Suntory": "1899", "Yamazaki, Hakushu & Chita": "Yamazaki, since 1923",
  // Agave
  "Casa Herradura (Brown-Forman)": "1870", "La Alteña": "1937", "Patrón Spirits (Bacardi)": "1989",
  "Casamigos (Diageo)": "2013", "Milagro (William Grant & Sons)": "1998", "Tres Agaves": "2008",
  "Mijenta": "2020", "Lalo Tequila": "2020", "Don Ramón Tequila": "1996",
  // Gin and vodka
  "Bruichladdich Distillery": "1881", "Bombay Spirits Co. (Bacardi)": "Bombay Sapphire, since 1987",
  "Maison Ferrand": "1989", "Philadelphia Distilling": "2005", "Caledonia Spirits": "2011", "Boatyard Distillery": "2016",
  "Black Forest Distillers (Pernod Ricard)": "2008", "Nolet Distillery": "1691", "Nolet Distillery (Diageo)": "1691",
  "Sipsmith (Beam Suntory)": "2009", "Southwestern Distillery": "2012", "Glendalough Distillery": "2011",
  "The 86 Co. (Brown-Forman)": "2012", "Prairie Organic Spirits (Phillips)": "Phillips Distilling, since 1912",
  "Porter's Gin": "2015", "Kaikyo Distillery": "2017", "Fabbri 1905": "1905",
  "Grey Goose (Bacardi)": "1997", "Fifth Generation Inc.": "Tito’s, since 1997", "Stoli Group": "Stolichnaya, since 1938",
  "Pittsburgh Distilling Co.": "Boyd & Blair, since 2008", "Waldemar Behn": "1892",
  // Rum
  "Mount Gay Rum Distilleries": "1703", "Destilería Serrallés": "1865", "Goslings Rum": "1806", "House of Angostura": "1824",
  "West Indies Rum Distillery": "1893", "Destilerías Unidas": "1959", "Destilerías Unidas (DUSA)": "1959",
  "Myers's (Sazerac)": "1879", "Ron Botran": "1939", "Papa's Pilar (Hemingway Rum Co.)": "2013",
  // Amari, aperitivi, vermouth
  "Fratelli Averna": "1868", "Fratelli Branca": "1845", "Montenegro (Gruppo Montenegro)": "1885", "Nonino Distillatori": "1897",
  "Luxardo": "1821", "Cinzano (Campari Group)": "1757", "Galliano (Lucas Bols)": "1896", "Peloni (Campari Group)": "1875",
  "Dubonnet (Heaven Hill in US)": "1846", "González Byass": "1835", "Casa Mariol": "1945",
};

/** Bottles whose maker name covers several brands, or is not the brand's own. */
const BY_SLUG: [RegExp, string][] = [
  [/^jameson-/, "Jameson, since 1780"], [/^redbreast-/, "Redbreast, since 1912"],
  [/^tanqueray-/, "Tanqueray, since 1830"], [/^johnnie-walker-/, "Johnnie Walker, since 1820"],
  [/^penelope-/, "Penelope, since 2018"], [/^chicken-cock-/, "Chicken Cock, founded 1856"],
  [/^bulleit-/, "Bulleit, since 1987"], [/^cynar$/, "Cynar, since 1952"], [/^aperol$/, "Aperol, since 1919"],
  [/^campari$/, "Campari, since 1860"], [/^market-alley-gin$/, "Thistle Finch, since 2013"],
];

export function makerSince(slug: string, maker: string | null | undefined): string | null {
  const key = maker?.trim().replaceAll("’", "'") ?? "";
  const text = BY_SLUG.find(([re]) => re.test(slug))?.[1] ?? (Object.hasOwn(BY_MAKER, key) ? BY_MAKER[key] : null);
  return text ? (/^\d{4}$/.test(text) ? `Since ${text}` : text) : null;
}
