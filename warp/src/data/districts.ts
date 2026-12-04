/**
 * THE CITY — what an arcology owner actually owns, and what it does for them.
 *
 * The rebuild had a `Sector` with four fields: a kind, an owner, and a condition number. It was
 * scenery. You could not build one, upgrade one, or lose one, and nothing on screen ever showed
 * you the place you were supposedly running.
 *
 * A district is the 4X unit. It sits in a ring around your spire, it has a level you pay to raise,
 * it produces something specific every week, and — the part that makes it worth having — the
 * skyline is drawn FROM this table, so a level you buy is a building that gets taller.
 *
 * WHAT EACH RING MEANS. The core is the arcology's own footing and can hold the expensive things.
 * The inner and outer rings are the city proper. The verge is what the Free City has instead of
 * suburbs: cheap, ugly, and where the people who service everything actually live. Building out is
 * cheaper than building up, and building up is worth more.
 */

export type DistrictKind =
  | "spire" | "residential" | "commercial" | "industrial"
  | "civic" | "docks" | "academy" | "barracks" | "pleasure"
  | "arena" | "clinic" | "garden" | "temple" | "exchange" | "dairy" | "power"
  | "therapy" | "restaurant" | "university" | "park" | "wall";

export interface DistrictDef {
  kind: DistrictKind;
  name: string;
  /** One line of what it is, in the voice of somebody who lives near it. */
  blurb: string;
  /** Cost to claim a vacant plot and put the first thing on it. */
  found: number;
  /** Cost per level after the first. Multiplied by the level being bought. */
  step: number;
  /** How tall it draws, per level, as a fraction of the spire. Shapes the skyline. */
  bulk: number;
  /** Its accent in the panorama. Deliberately desaturated — the skyline is a city at dusk, not
   *  a pie chart, and eight fully saturated hues across a horizon is a toy. */
  hue: string;
  /** Highest level it can reach without a doctrine or a project unlocking more. */
  cap: number;
  /** What one level produces each week. Read by engine/city.ts. */
  yields: Partial<{
    cash: number;
    /** Citizens housed. The population ceiling is the sum of these. */
    housing: number;
    prosperity: number;
    security: number;
    /** Reduces the cost of everything you build, as a percentage per level. */
    industry: number;
    /** Trade reach, in regions. Docks are the only source. */
    reach: number;
    /** Weekly skill gain multiplier for every slave in training. */
    schooling: number;
    /** Military strength, which is the only currency the neighbours read. */
    arms: number;
    rep: number;
    /** A weekly lift for any of your slaves who is fracturing or broken. Therapy offices. */
    mending: number;
    /** A little hope every week for everyone in the household, who eat from it. Restaurants. */
    fare: number;
    /** Pollution taken out of the air every week. Parks. */
    clean: number;
  }>;
  /** Only on these rings (engine/city canRaise). */
  rings?: number[];
  /** Doctrines that want this built, and pay reputation for it. */
  favoured_by?: string[];
  /** What it does to the household, if anything. The city is not separate from the people in it. */
  household?: string;
}

export const DISTRICTS: DistrictDef[] = [
  {
    kind: "spire", name: "The Spire", blurb: "Your arcology. You own everything above the ninetieth floor.",
    found: 0, step: 40000, bulk: 1, hue: "#8f7a52", cap: 8,
    yields: { rep: 40, prosperity: 2, cash: 900 },
    household: "Each level adds four slots to your facilities.",
  },
  {
    kind: "residential", name: "Housing block", blurb: "Housing for the arcology's workers.",
    found: 9000, step: 7000, bulk: 0.34, hue: "#6b7a8f", cap: 6,
    yields: { housing: 900, cash: 340, prosperity: 1 },
    favoured_by: ["paternalist", "repopulation"],
  },
  {
    kind: "commercial", name: "Commercial row", blurb: "Shops and storefronts. Rents go up every year.",
    found: 14000, step: 11000, bulk: 0.42, hue: "#8f7d5e", cap: 6,
    yields: { cash: 1400, prosperity: 3 },
    favoured_by: ["hedonist", "professionalism"],
  },
  {
    kind: "industrial", name: "Works", blurb: "Factories and recycling plants.",
    found: 12000, step: 9000, bulk: 0.5, hue: "#7a6b60", cap: 6,
    yields: { industry: 6, cash: 700, prosperity: -1 },
    favoured_by: ["cummunism"],
  },
  {
    kind: "civic", name: "Civic hall", blurb: "Courts, the slave registry and the police.",
    found: 16000, step: 13000, bulk: 0.38, hue: "#7d8578", cap: 5,
    yields: { security: 7, rep: 18, prosperity: 1 },
    favoured_by: ["paternalist", "chattel_religion"],
    household: "Standing orders work better, and the police flag problems for you.",
  },
  {
    kind: "docks", name: "Docks", blurb: "The docks, where all imports arrive. Embargoes hit here first.",
    found: 20000, step: 15000, bulk: 0.3, hue: "#5f7a7d", cap: 5,
    yields: { reach: 1, cash: 1100, industry: 2 },
    household: "More slaves come through the market.",
  },
  {
    kind: "academy", name: "Academy", blurb: "Schools and training halls.",
    found: 22000, step: 17000, bulk: 0.36, hue: "#7a7290", cap: 4,
    yields: { schooling: 0.35, rep: 22, prosperity: 1 },
    favoured_by: ["professionalism", "chinese", "paternalist"],
    household: "Slaves in classes learn faster, and the schoolroom can teach more.",
  },
  {
    kind: "barracks", name: "Barracks", blurb: "Military bases and armories.",
    found: 24000, step: 19000, bulk: 0.28, hue: "#8a6a5e", cap: 5,
    yields: { arms: 12, security: 5 },
    favoured_by: ["roman", "neo_imperial"],
    household: "Raids no longer reach the residential ring.",
  },
  {
    kind: "pleasure", name: "Pleasure quarter", blurb: "Brothels, clubs and entertainment. The main reason visitors come here.",
    found: 18000, step: 14000, bulk: 0.32, hue: "#8f6478", cap: 6,
    yields: { cash: 2100, rep: 12, prosperity: 2, security: -3 },
    favoured_by: ["hedonist", "degradationist", "supplication"],
    household: "Whores and public servants earn more.",
  },
  {
    kind: "arena", name: "Arena", blurb: "Fights, races and public punishments, in front of forty thousand seats.",
    found: 26000, step: 20000, bulk: 0.3, hue: "#8a7358", cap: 5,
    yields: { rep: 28, cash: 700, prosperity: 1, security: -1 },
    favoured_by: ["roman", "aztec", "physical_idealist", "degradationist"],
  },
  {
    kind: "clinic", name: "Clinic tower", blurb: "Surgery, fertility and body work, open all night.",
    found: 20000, step: 15000, bulk: 0.44, hue: "#6f8a86", cap: 5,
    yields: { prosperity: 3, rep: 10, cash: 500 },
    favoured_by: ["paternalist", "transformation", "eugenics", "repopulation"],
  },
  {
    kind: "garden", name: "Sky garden", blurb: "Terraced gardens and orchards. The only green for miles.",
    found: 15000, step: 11000, bulk: 0.26, hue: "#5f7d5a", cap: 5,
    yields: { prosperity: 4, rep: 8, housing: 150 },
    favoured_by: ["pastoralist", "body_purist", "edo", "chinese"],
  },
  {
    kind: "temple", name: "Temple", blurb: "Where the arcology worships. What it worships is up to you.",
    found: 21000, step: 16000, bulk: 0.36, hue: "#8c7a66", cap: 5,
    yields: { rep: 30, security: 2 },
    favoured_by: ["chattel_religion", "aztec", "egyptian", "arabian"],
  },
  {
    kind: "exchange", name: "Exchange tower", blurb: "Banks, brokers and the slave futures market.",
    found: 30000, step: 24000, bulk: 0.62, hue: "#5d6c80", cap: 6,
    yields: { cash: 1900, prosperity: 2, security: -1 },
    favoured_by: ["professionalism", "neo_imperial"],
  },
  {
    kind: "dairy", name: "Dairy", blurb: "Milking halls and stalls. The product ships worldwide.",
    found: 17000, step: 13000, bulk: 0.3, hue: "#8a8270", cap: 6,
    yields: { cash: 1500, rep: 4, prosperity: -1 },
    favoured_by: ["pastoralist", "expansionist", "cummunism"],
  },
  {
    kind: "therapy", name: "Therapy offices", blurb: "Counsellors for the citizens, and for owners who'd rather their broken slaves worked.",
    found: 13000, step: 9500, bulk: 0.22, hue: "#7f8f86", cap: 4,
    yields: { mending: 1, prosperity: 2, rep: 6 },
    favoured_by: ["paternalist", "chinese"],
    household: "Your slaves who are fracturing or broken pull back a little every week, more with each level.",
  },
  {
    kind: "restaurant", name: "Restaurant row", blurb: "Kitchens, bars and terraces, and slaves serving in whatever the dress code allows.",
    found: 11000, step: 8500, bulk: 0.24, hue: "#9a6f52", cap: 6,
    yields: { cash: 1100, prosperity: 3, rep: 5, fare: 1 },
    favoured_by: ["hedonist", "edo", "arabian"],
    household: "Your household eats from it, and a decent meal every day keeps their hopes up a little.",
  },
  {
    kind: "university", name: "University", blurb: "Lecture halls, labs and a library, for citizens' children and the arcology's research.",
    found: 28000, step: 21000, bulk: 0.4, hue: "#7d7468", cap: 5,
    yields: { schooling: 0.2, industry: 3, rep: 26, prosperity: 3 },
    favoured_by: ["professionalism", "transformation", "eugenics"],
    household: "Slaves in classes learn faster, and the research makes everything you build a little cheaper.",
  },
  {
    kind: "park", name: "Public gardens", blurb: "Lawns, a pond and paths on the ground, for anyone who wants to remember what grass is.",
    found: 8000, step: 6000, bulk: 0.08, hue: "#5a7d4e", cap: 4,
    yields: { prosperity: 3, clean: 1, rep: 6 },
    favoured_by: ["pastoralist", "body_purist", "paternalist"],
    household: "Every level takes a little pollution out of the air.",
  },
  {
    kind: "wall", name: "Border wall", blurb: "Concrete and wire and towers, with a single gate, so nobody gets in without you knowing about it, and nobody gets out at all.",
    found: 25000, step: 18000, bulk: 0.2, hue: "#6f6a62", cap: 5, rings: [2, 3],
    yields: { security: 8, arms: 6, prosperity: -1 },
    favoured_by: ["neo_imperial", "roman"],
    household: "It runs round the whole platform, so raiders hit it first, and a slave who runs finds she has a wall to climb.",
  },
  {
    kind: "power", name: "Power plant", blurb: "Reactors and cooling towers. The lights stay on through a siege.",
    found: 22000, step: 16000, bulk: 0.4, hue: "#6c6c70", cap: 5,
    yields: { industry: 4, security: 3, prosperity: 1 },
  },
];

export const DISTRICT_BY_KIND: Record<DistrictKind, DistrictDef> =
  Object.fromEntries(DISTRICTS.map((d) => [d.kind, d])) as Record<DistrictKind, DistrictDef>;

/** The rings, outward. Building out is cheap and shallow; building up is expensive and pays. */
export const RINGS = [
  { id: 0, name: "the core", mult: 1.6, slots: 1 },
  { id: 1, name: "the inner ring", mult: 1.25, slots: 6 },
  { id: 2, name: "the outer ring", mult: 1.0, slots: 8 },
  { id: 3, name: "the verge", mult: 0.75, slots: 8 },
] as const;

/**
 * THE WORLD BEYOND THE CITY — what the docks reach.
 *
 * The original's map was three neighbours with an attitude number. Trade regions are the explore
 * half of the game: each one is worth something specific, costs a dock level of reach to open, and
 * carries a risk that is the honest reason nobody has already taken it.
 */
export interface Region {
  id: string;
  name: string;
  /** Dock reach needed before a route can be opened at all. */
  reach: number;
  /** Cost to open the route. */
  open: number;
  /** Per week, once open. */
  cash: number;
  /** 0–1 chance per week something goes wrong out there. */
  risk: number;
  /** What it sends you, beyond money. */
  note: string;
  /** Bodies per week, on average, at a discount — the reason most of these routes exist. */
  supply?: number;
}

export const REGIONS: Region[] = [
  { id: "cape", name: "The Cape", reach: 1, open: 12000, cash: 1400, risk: 0.04,
    note: "Bulk goods and shipping." },
  { id: "delta", name: "The Delta", reach: 1, open: 18000, cash: 900, risk: 0.10, supply: 0.5,
    note: "Mostly debt slaves, with clean paperwork." },
  { id: "steppe", name: "The Steppe", reach: 2, open: 26000, cash: 1900, risk: 0.14, supply: 0.35,
    note: "Metals, horses, and girls sold by their families." },
  { id: "archipelago", name: "The Archipelago", reach: 2, open: 31000, cash: 2600, risk: 0.09,
    note: "Fuel, and a bank that doesn't ask questions." },
  { id: "interior", name: "The Interior", reach: 3, open: 44000, cash: 3400, risk: 0.22, supply: 0.8,
    note: "A failed state, and a steady supply of refugees." },
  { id: "north", name: "The Northern Cities", reach: 4, open: 60000, cash: 5200, risk: 0.06,
    note: "Old money, and buyers who pay full price for trained slaves." },
];

export const REGION_BY_ID: Record<string, Region> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
