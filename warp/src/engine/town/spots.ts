/**
 * SPOTS — every place you can stand, derived from the city's districts and the rooms of the tower.
 *
 * Nothing here is stored. The list is rebuilt from engine/city's districts (kind and level) and the
 * facilities that are built, and cached against a cheap signature of those, so it is the same list
 * every time for the same city and grows as the city does. Ids never change when a level is raised:
 * a higher level only adds venues.
 */
import type { SaveState } from "../types";
import type { Spot, SpotUse } from "./types";
import type { DistrictKind } from "../../data/districts";
import { RINGS } from "../../data/districts";
import { ELSEWHERE, PLACE_BY_ID, type PlaceDef } from "../../data/places";
import { cityOf } from "../city";
import { openPlaces } from "../places";
import { rng } from "../rng";

/* ── what each kind of district holds ─────────────────────────────────────────────────────── */

interface VenueTpl {
  key: string;
  /** Possible names. Which one a district gets depends on where it stands, so two flats districts differ. */
  names: string[];
  use: SpotUse;
  look: string;
  privacy: "private" | "household" | "public";
  /** The district level at which it opens. Level one shows the templates with min 1. */
  min: number;
}
interface Kind { streets: string[]; street_look: string; venues: VenueTpl[] }

const v = (key: string, use: SpotUse, privacy: VenueTpl["privacy"], min: number, names: string[], look: string): VenueTpl =>
  ({ key, names, use, privacy, min, look });

const KINDS: Record<DistrictKind, Kind> = {
  spire: {
    streets: ["the Foot of the Spire", "the Lower Atrium", "Spire Plaza"],
    street_look: "The base of your arcology rises overhead in glass and steel while citizens cross the polished floor and lift machinery hums.",
    venues: [
      v("offices", "work", "public", 1, ["the Arcology Offices", "the Steward's Hall", "the Management Floors"],
        "Clerks and stewards hurry between glass-walled offices on the management floors where screens glow with rent rolls and a bell announces each arriving lift."),
      v("shops", "market", "public", 1, ["the Atrium Shops", "the Lobby Arcade", "the Spire Bazaar"],
        "A bright arcade of small shops and kiosks lines the atrium floor and visitors drift past the windows while shopkeepers call out their wares."),
      v("cafe", "leisure", "public", 2, ["the Atrium Cafe", "the Lift Lobby Bar", "the Skylight Cafe"],
        "Residents and visiting merchants sit at small tables under a high skylight and the smell of coffee mixes with quiet talk of deals."),
      v("guard", "civic", "public", 3, ["the Guard Post", "the Spire Watch Desk", "the Security Hall"],
        "Armed guards in the arcology's colours stand behind a long desk of monitors and check the papers of everyone coming in."),
    ],
  },
  residential: {
    streets: ["the Tannery Rows", "Lamplighter Street", "Cobbler's Walk", "Washline Lane", "Stair Street", "Kettle Row"],
    street_look: "Narrow streets run between tall flats where washing hangs from every balcony and children play loudly while neighbours call to each other from the windows.",
    venues: [
      v("flats", "home", "household", 1, ["Marlow Court", "Tanner House", "the Osier Flats", "Kettle Court", "Lowell Block", "Pennyroyal House"],
        "A tall block of small flats shares one stairwell that smells of cooking and the doors stand open so every family knows the others' business."),
      v("shop", "work", "public", 1, ["Pell's Corner Shop", "the Dunmore Grocery", "Hobb's Provisions", "the Little Larder", "Wick's Stores", "Amory's Corner"],
        "A cramped corner shop sells bread and cheap household goods across a worn counter while the owner watches the door with a tired eye."),
      v("bar", "leisure", "public", 2, ["the Rusty Kettle", "the Drover's Rest", "the Wick & Candle", "Mulligan's Bar", "the Crooked Stair", "the Thirsty Cat"],
        "A low bar with scarred tables and a smoky back room where neighbours drink cheap beer after their shifts and argue about the rent."),
      v("tenement", "home", "household", 3, ["Ashgrove Tenement", "the Long Tenement", "Birch Row Buildings", "Cinder Court", "Saltpetre House", "the Dovecote"],
        "An older tenement with damp stairs and thin walls holds several families on every floor and the landlord is rarely seen anywhere near it."),
    ],
  },
  commercial: {
    streets: ["Market Row", "the Gilt Arcade", "Mercer Street", "Tallow Parade", "Ledger Walk"],
    street_look: "Shopfronts line both sides of the street under bright awnings and clerks and customers push through the crowd beneath a steady din of haggling.",
    venues: [
      v("store", "work", "public", 1, ["Verrick & Sons", "the Corbin Emporium", "Hale's Dry Goods", "the Grayling Store", "Ostler & Pike"],
        "A busy general store has shelves of cloth and tools up to the ceiling and a clerk measures fabric while a bell rings."),
      v("stalls", "market", "public", 1, ["the Covered Market", "Pennywhistle Arcade", "the Tin Roof Stalls", "the Penny Bazaar", "Crier's Market"],
        "Stallholders under a tin roof shout their prices over crates of fruit and secondhand goods while the smell of frying dough drifts through the crowd."),
      v("tearoom", "leisure", "public", 2, ["the Gilded Cup", "Orrin's Tea Rooms", "the Brass Kettle", "the Silver Spoon", "the Quiet Saucer"],
        "A tea room with small round tables and a polished counter where merchants sit over their papers and gossip quietly about the price of everything."),
      v("dealer", "market", "public", 3, ["Harrow & Vance, Dealers", "the Varga Slave House", "Pellam's Slave Exchange", "the Corvin Slave Mart", "Dunning's Slave House"],
        "A licensed dealer's showroom has a raised platform and a clerk's desk where buyers inspect the stock and prices are chalked on slates."),
    ],
  },
  industrial: {
    streets: ["the Slag Road", "Foundry Lane", "the Smelter Yards", "Ironmonger's Way", "Cinder Street"],
    street_look: "Long brick sheds and chimneys line the road where carts rumble through the loading gates and the air tastes of hot metal and oil.",
    venues: [
      v("works", "work", "public", 1, ["the Brennan Foundry", "Kessel Fabrication", "the Ropewalk Mill", "Dray & Hale Machining", "the Ashby Works"],
        "A noisy workshop where men and slaves feed metal into presses while foremen shout over the clatter and sparks fall onto the stone floor."),
      v("canteen", "leisure", "public", 1, ["the Shift Canteen", "Ma Odell's Kitchen", "the Furnace Cafe", "the Tin Mug"],
        "A plain canteen with long benches and steaming pots where workers eat in their dust-covered clothes and complain about the foreman."),
      v("yard", "work", "public", 2, ["the Scrap Yard", "Rusk Salvage", "the Recycling Yard", "Tolliver's Salvage"],
        "A yard piled with broken machinery and bales of scrap where a crane swings overhead and slaves sort metal under a gang boss."),
      v("hall", "civic", "public", 3, ["the Workers' Hall", "the Guildhouse", "the Millhands' Hall", "Tanners' Hall"],
        "A bare meeting hall with a cast iron stove and rows of folding chairs where workers argue over pay and hours beneath a faded banner."),
    ],
  },
  civic: {
    streets: ["Court Street", "the Registry Steps", "Statute Square", "Magistrate's Walk", "Seal Street"],
    street_look: "Wide stone steps and iron railings front the offices of the city while petitioners queue in the shade and clerks hurry past with files.",
    venues: [
      v("registry", "work", "public", 1, ["the Slave Registry", "the Records Office", "the Deeds Registry", "the Registrar's Hall"],
        "Long counters and tall filing cabinets fill the registry where clerks stamp transfer papers all day and owners wait on benches."),
      v("court", "civic", "public", 1, ["the Magistrates' Court", "the Hall of Judgement", "the Assize Court", "the Lower Court"],
        "A high panelled courtroom where a magistrate hears disputes over debts and property while an usher calls each case and the public gallery murmurs."),
      v("watch", "civic", "public", 2, ["the Watch House", "the Constables' Post", "the Guard Station", "the Peace Office"],
        "Constables in grey coats come and go through the doors of the watch house while a sergeant writes in a ledger behind a scarred desk."),
      v("cells", "lockup", "private", 3, ["the Holding Cells", "the City Lockup", "the Remand House", "the Debtors' Cells"],
        "A row of barred cells under the courthouse holds debtors and brawlers on straw benches and the corridor smells of damp stone and old tobacco."),
    ],
  },
  docks: {
    streets: ["Quay Street", "the Long Wharf", "Tideway", "Gantry Road", "Anchor Row"],
    street_look: "Cranes swing over the quay and crates are stacked beside the water while gulls cry and stevedores shout across the wet planks.",
    venues: [
      v("wharf", "work", "public", 1, ["the Customs Wharf", "Pier Nine", "the Cargo Quay", "the Bonded Wharf"],
        "Stevedores haul crates off a moored freighter under the eye of a customs officer and the whole quay smells of tar and brine."),
      v("tavern", "leisure", "public", 1, ["the Rope & Anchor", "the Drowned Rat", "the Salt Barrel", "the Tarred Gull"],
        "A dark tavern full of sailors and dockhands where the floor is sticky with spilled beer and someone is always playing a fiddle badly."),
      v("pens", "lockup", "public", 2, ["the Receiving Pens", "the Arrival Sheds", "the Quarantine Pens", "the Landing Pens"],
        "Newly landed slaves wait in long wire pens while clerks tally them off a manifest and a medic walks the rows with a lamp."),
      v("chandlery", "market", "public", 3, ["Marsh's Chandlery", "the Ship's Store", "the Tar & Canvas", "Jenks & Daughter, Chandlers"],
        "A cluttered ship's store sells rope and lamp oil and canvas by the yard and the owner knows the news of every vessel in port."),
    ],
  },
  academy: {
    streets: ["Lecture Row", "the Cloister Walk", "Slate Street", "Primer Lane", "Chalk Walk"],
    street_look: "Young citizens in neat uniforms cross a quiet street of grey stone halls and a bell rings somewhere to mark the end of the hour.",
    venues: [
      v("classrooms", "work", "public", 1, ["the Lower Classrooms", "the Teaching Halls", "the Training Halls", "the Slate Rooms"],
        "Rows of desks face a blackboard in a long classroom where an instructor drills a class of students and slaves in letters, manners and numbers."),
      v("library", "leisure", "public", 1, ["the Reading Room", "the Academy Library", "the Quiet Hall", "the Lamp Room"],
        "A hushed library of dark shelves and green reading lamps where students bend over their books and a librarian shushes anyone who whispers."),
      v("dormitory", "home", "household", 2, ["the Students' Dormitory", "Cullen Hall", "the Boarders' House", "Pryor House"],
        "A plain dormitory of narrow beds and trunks where students share rooms along a long corridor and wet boots dry by the stairs."),
      v("quad", "leisure", "public", 3, ["the Exercise Yard", "the Cloister Court", "the Green Quad", "the Fountain Court"],
        "Students lounge on the grass of a cloistered courtyard around an old fountain and a tutor paces slowly under the arches with a book."),
    ],
  },
  barracks: {
    streets: ["Parade Road", "Bastion Row", "Drill Ground Road", "Sentry Way", "Bugle Lane"],
    street_look: "Soldiers in dusty fatigues march in step along the straight road between low concrete blocks and a sergeant barks orders somewhere out of sight.",
    venues: [
      v("guardhouse", "work", "public", 1, ["the Main Guardhouse", "the Gatehouse", "Post One", "the Sentry Box"],
        "Two sentries check passes at a barrier beside the guardhouse while off-duty soldiers lean on the wall and watch everyone who walks past."),
      v("mess", "leisure", "public", 1, ["the Soldiers' Mess", "the Mess Hall", "the Rifleman's Canteen", "the Ration Hall"],
        "A noisy mess hall of long tables where soldiers eat from steel trays and swap stories about the posts they have served."),
      v("quarters", "home", "household", 2, ["the Enlisted Quarters", "Barrack Block C", "the Long Dormitory", "Block Four"],
        "Rows of bunks stand beneath footlockers in a bare barrack room and every blanket is folded with the same sharp corners."),
      v("armory", "work", "private", 3, ["the Armory", "the Weapons Store", "the Quartermaster's Stores", "the Arms Cage"],
        "A locked armory where rifles stand in racks behind steel mesh and a quartermaster signs out each weapon with a stub of pencil."),
    ],
  },
  pleasure: {
    streets: ["Lantern Street", "the Velvet Mile", "Rouge Row", "Candle Walk", "Gaslight Alley"],
    street_look: "Coloured lamps glow above doorways along the street and music spills from every other entrance while doormen call out to passing customers.",
    venues: [
      v("brothel", "work", "public", 1, ["the Rose House", "Madame Vey's", "the Silk Door", "the Blue Room", "the Garnet House"],
        "A well-lit brothel with plush chairs in the lobby where hostesses and slaves greet visitors beneath hanging lamps and a doorman checks every purse."),
      v("club", "leisure", "public", 1, ["the Velvet Club", "Club Meridian", "the Mirror Room", "the Gilt Lounge", "the Ember Club"],
        "A crowded club with a dance floor and low tables where a band plays under red lights and servers carry drinks through the haze."),
      v("showroom", "market", "public", 2, ["the Auction Parlour", "the House of Offerings", "the Satin Showroom", "Calloway's Parlour"],
        "A velvet-draped showroom where trained pleasure slaves stand on low platforms for prospective buyers while an attendant recites their accomplishments and prices."),
      v("baths", "leisure", "public", 3, ["the Steam Baths", "Hollis Baths", "the Jade Baths", "the Lotus Baths"],
        "A tiled bathhouse of warm pools and steam rooms where attendants carry towels and patrons lounge in the heat murmuring over their wine."),
    ],
  },
  arena: {
    streets: ["Colosseum Road", "the Sand Approach", "Gladiator's Way", "Tier Street", "Roar Lane"],
    street_look: "A huge stone bowl looms over the road and vendors sell food to the crowds streaming toward the gates while drums beat inside.",
    venues: [
      v("yard", "work", "public", 1, ["the Fighters' Yard", "the Training Pit", "the Gladiators' Yard", "the Sand Yard"],
        "Fighters spar with blunted blades on packed sand while a trainer shouts corrections and slaves rake the ground and carry water between bouts."),
      v("stands", "leisure", "public", 1, ["the Lower Stands", "the Cheap Seats", "the Rail", "the Gallery Tiers"],
        "Row upon row of stone seats rise around the sand where the crowd roars at every blow and vendors push through selling beer."),
      v("betting", "market", "public", 2, ["the Betting Hall", "Odds Row", "the Bookmaker's Ring", "the Tally House"],
        "Bookmakers chalk the odds on tall boards in a noisy hall and punters crowd the windows with their coins and their tips."),
      v("cells", "lockup", "private", 3, ["the Fighters' Cells", "the Under-Arena", "the Waiting Cells", "the Cage Corridor"],
        "A low corridor beneath the stands holds the fighters in iron-barred cells and the roar of the crowd drifts down through the stone above."),
    ],
  },
  clinic: {
    streets: ["Surgeon's Row", "Lancet Street", "the Ward Walk", "Mercy Street", "Bandage Lane"],
    street_look: "White-fronted towers line the street and nurses in clean tunics hurry between them while ambulances wait at the kerb and the air smells of disinfectant.",
    venues: [
      v("surgery", "work", "household", 1, ["the Day Surgery", "the Operating Floors", "the Theatre Block", "the Cutting Rooms"],
        "Surgeons in green gowns scrub up outside gleaming theatres where a patient lies under bright lamps and the monitors beep in a steady rhythm."),
      v("reception", "care", "public", 1, ["the Reception Hall", "the Waiting Rooms", "the Intake Desk", "the Appointment Hall"],
        "A bright waiting hall of padded chairs where patients and owners with their slaves sit quietly until a nurse calls out the next name."),
      v("fertility", "care", "household", 2, ["the Fertility Wing", "the Maternity Floor", "the Cradle Wing", "the Conception Rooms"],
        "A hushed corridor of private consulting rooms where doctors discuss cycles and treatments with couples and owners and soft music plays from hidden speakers."),
      v("pharmacy", "market", "public", 3, ["the Dispensary", "Alder's Pharmacy", "the Night Pharmacy", "the Glass Jar"],
        "A long dispensary counter backed by rows of labelled bottles where a pharmacist counts pills into paper packets and lowers her voice for each customer."),
    ],
  },
  garden: {
    streets: ["Terrace Walk", "Orchard Row", "the Trellis Path", "Fern Steps", "Blossom Way"],
    street_look: "Stone steps climb between terraces of fruit trees and flower beds and the air is warm and sweet with blossom and the hum of bees.",
    venues: [
      v("orchard", "work", "public", 1, ["the Orchard Terraces", "the Fruit Terraces", "the Vine Terrace", "the Pear Walk"],
        "Gardeners and slaves in straw hats pick fruit from laden trees on the sunny terrace and carry baskets down narrow steps toward the packing sheds."),
      v("pavilion", "leisure", "public", 1, ["the Tea Pavilion", "the Lily Pavilion", "the Shaded Pavilion", "the Jasmine Pavilion"],
        "A latticed pavilion with cushioned benches stands above a lily pond where couples sip tea and watch the light move over the water."),
      v("stalls", "market", "public", 2, ["the Flower Stalls", "the Greengrocers' Stalls", "the Seed Market", "the Garland Stalls"],
        "Stallholders arrange buckets of cut flowers and baskets of fruit along the path and call out the prices to anyone strolling by."),
      v("glasshouse", "leisure", "public", 3, ["the Glasshouse", "the Palm House", "the Orchid House", "the Fern House"],
        "Damp warm air fills a tall glasshouse of palms and orchids where visitors wander slowly along gravel paths and drops fall from the leaves."),
    ],
  },
  temple: {
    streets: ["Pilgrim Way", "Votive Lane", "the Processional", "Censer Street", "Bell Row"],
    street_look: "Worshippers in plain dress walk toward a great stone doorway while incense drifts down the steps and a deep bell tolls from a high tower.",
    venues: [
      v("vestry", "work", "household", 1, ["the Vestry", "the Priests' Offices", "the Almonry", "the Temple Stewards' Hall"],
        "Priests in pale robes and clerks at writing desks tally offerings and arrange the rotas for the week while a boy sweeps the stone floor."),
      v("sanctuary", "worship", "public", 1, ["the Great Sanctuary", "the Hall of Offerings", "the Nave", "the Inner Court"],
        "A vaulted sanctuary of candlelight and carved stone where the faithful kneel in rows and a priest chants low from a raised pulpit."),
      v("lodgings", "home", "household", 2, ["the Priests' Lodgings", "the Cloister Cells", "the Novices' House", "the Pilgrim Hostel"],
        "Plain cells open off a quiet cloister where novices and pilgrims sleep on narrow beds and rise before dawn for the first prayers."),
      v("hospice", "care", "public", 3, ["the Almshouse", "the Hospice", "the House of Mercy", "the Poor Ward"],
        "A long ward of simple beds where the temple feeds the sick and the destitute and volunteers in grey robes move quietly among them."),
    ],
  },
  exchange: {
    streets: ["Bourse Street", "Ticker Row", "the Brokers' Walk", "Ledger Square", "Premium Street"],
    street_look: "Men and women in dark suits hurry across the polished stone of the square while messengers dodge between them and tickers chatter from every doorway.",
    venues: [
      v("floor", "work", "public", 1, ["the Trading Floor", "the Bourse", "the Great Exchange Hall", "the Brokers' Floor"],
        "Hundreds of brokers shout and wave slips of paper across a vast floor under a board of changing prices while runners sprint between the desks."),
      v("club", "leisure", "public", 1, ["the Brokers' Club", "the Gilded Table", "the Mahogany Room", "the Speculators' Lounge"],
        "Leather armchairs and low lamps fill a private members' club where financiers sip brandy and trade rumours in low and careful voices."),
      v("futures", "market", "public", 2, ["the Futures Pit", "the Slave Futures Desk", "the Commodities Ring", "the Forward Market"],
        "A circular pit where traders bid on shipments of goods and slaves still weeks from landing while clerks chalk each new price on a board."),
      v("bank", "work", "private", 3, ["the Counting House", "Aldous & Crane, Bankers", "the Merchant Bank", "the Strongroom Bank"],
        "Tellers behind brass grilles count stacks of notes in a high marble hall while a guard in a grey coat watches every client."),
    ],
  },
  dairy: {
    streets: ["Churn Lane", "Pail Street", "the Milk Road", "Stall Row", "Curd Alley"],
    street_look: "Tanker carts rattle along the road between low whitewashed sheds and the air is thick with the warm sweet smell of milk.",
    venues: [
      v("hall", "work", "household", 1, ["the Milking Hall", "Hall Number Two", "the Long Barn", "the Pump Hall"],
        "A tiled hall of stalls and humming milking machines where attendants in rubber aprons check dials and hose the floor between shifts."),
      v("counter", "market", "public", 1, ["the Cream Counter", "the Dairy Shop", "the Pail & Churn", "the Curd Stall"],
        "A cool shop with marble counters sells jugs of milk and wheels of cheese and customers queue patiently with their own bottles."),
      v("quarters", "home", "household", 2, ["the Herd Quarters", "the Stall Dormitory", "the Calving Barn", "the Resting Barn"],
        "A warm straw-floored barn of private stalls where the herd sleeps between milkings and an attendant checks each one by lamplight."),
      v("tasting", "leisure", "public", 3, ["the Tasting Room", "the Creamery Cafe", "the Buttery", "the Milk Bar"],
        "A pale wooden tasting room where buyers sample milk and cream from small glasses and a manager explains each blend and its price."),
    ],
  },
  power: {
    streets: ["Turbine Road", "Cooling Lane", "the Conduit Way", "Pylon Street", "Dynamo Row"],
    street_look: "Huge pipes and cables run overhead along the road and the ground trembles faintly from the turbines while steam rises from the cooling towers.",
    venues: [
      v("control", "work", "private", 1, ["the Control Room", "the Switchboard", "the Reactor Office", "the Grid Room"],
        "Technicians watch rows of dials and flickering lamps in a dim control room and one of them calls out readings to the shift chief."),
      v("bar", "leisure", "public", 1, ["the Linemen's Bar", "the Live Wire", "the Cooling Tower Tap", "the Spark Gap"],
        "A hot cramped bar full of plant workers still in their overalls who drink quickly and shout over the constant hum of the machines."),
      v("turbines", "work", "private", 2, ["the Turbine Hall", "the Generator Floor", "the Boiler House", "the Steam Floor"],
        "Enormous turbines spin behind safety rails in a cavernous hall and workers in ear defenders walk the catwalks checking gauges."),
    ],
  },
  therapy: {
    streets: ["Quiet Street", "Cedar Close", "Calm Row", "the Counsellors' Walk", "Willow Street"],
    street_look: "Tidy brick offices with brass plates stand along a hushed tree-lined street where people walk slowly and few of them speak above a murmur.",
    venues: [
      v("consulting", "work", "private", 1, ["the Consulting Rooms", "the Listening Rooms", "Dr. Amis's Practice", "the Quiet Rooms"],
        "A therapist sits across from a patient in a softly lit room of armchairs and shaded lamps and writes slowly while the clock ticks."),
      v("waiting", "care", "public", 1, ["the Quiet Waiting Room", "the Garden Waiting Room", "the Fern Room", "the Waiting Parlour"],
        "A calm waiting room of pale walls and potted ferns where owners sit with their slaves and nobody meets anyone else's eye."),
      v("group", "care", "household", 2, ["the Group Room", "the Circle Room", "the Sharing Hall", "the Talking Room"],
        "Chairs are arranged in a circle in a bright room where a facilitator invites a group of patients to speak about their troubles."),
      v("recovery", "care", "household", 3, ["the Recovery Suites", "the Rest Wing", "the Convalescent Rooms", "the Mending House"],
        "Quiet suites with soft beds and shuttered windows where fragile patients are brought to rest and a nurse looks in every hour."),
    ],
  },
  restaurant: {
    streets: ["Terrace Row", "Spice Street", "Saucepan Lane", "the Long Table", "Platter Walk"],
    street_look: "Awnings and string lights stretch over tables set out along the pavement and the smell of grilled meat and spices drifts down the street.",
    venues: [
      v("restaurant", "work", "public", 1, ["the Copper Pot", "Anselm's", "the Saffron Room", "the Long Spoon", "the Cinnamon Door"],
        "Waiters and waitresses weave between crowded tables with laden trays while the kitchen clatters behind a swinging door and a maitre d' greets newcomers."),
      v("bar", "leisure", "public", 1, ["the Tipsy Heron", "the Cut Lemon", "the Low Lantern", "the Copper Cork"],
        "A polished wooden bar under glowing lamps where a bartender shakes cocktails for diners waiting on a table and the chatter is warm and loud."),
      v("terrace", "leisure", "public", 2, ["the Roof Terrace", "the Sunset Terrace", "the Awning Terrace", "the Balcony Tables"],
        "Diners linger over wine at tables on an open terrace above the street and watch the lights of the city come on one by one."),
      v("stalls", "market", "public", 3, ["the Noodle Stalls", "Skewer Alley", "the Night Food Stalls", "the Hawker Row"],
        "Cooks fan charcoal and fry noodles in blackened woks at a row of cheap food stalls while hungry customers jostle for a stool."),
    ],
  },
  university: {
    streets: ["Quadrangle Row", "Scholar's Walk", "Gown Street", "Folio Lane", "the Reading Walk"],
    street_look: "Students in dark gowns cross the grey quadrangle with armfuls of books and bells ring from a clock tower above the old stone arches.",
    venues: [
      v("lecture", "work", "public", 1, ["the Lecture Halls", "the Great Hall", "the Theatre of Letters", "the Tiered Theatre"],
        "A professor lectures from a raised desk in a steep tiered hall while students scribble notes and a few at the back are asleep."),
      v("library", "leisure", "public", 1, ["the University Library", "the Reading Gallery", "the Stacks", "the Old Library"],
        "Tall shelves of leather-bound volumes rise into the shadows of an old library and the only sounds are turning pages and the occasional cough."),
      v("labs", "work", "private", 2, ["the Laboratories", "the Research Wing", "the Experiment Rooms", "the Science Block"],
        "Researchers in white coats bend over benches of glass tubes and burners in a bright laboratory that smells faintly of chemicals."),
      v("common", "leisure", "public", 3, ["the Senior Common Room", "the Student Union", "the Refectory", "the Fellows' Parlour"],
        "A shabby common room of worn armchairs and long tables where students and fellows argue over tea about politics and the price of books."),
    ],
  },
  park: {
    streets: ["the Green Mile", "Pond Path", "Bench Row", "Lawn Walk", "Chestnut Avenue"],
    street_look: "Gravel paths wind between lawns and old chestnut trees where families stroll and children chase each other beside a duck pond.",
    venues: [
      v("lodge", "work", "public", 1, ["the Keepers' Lodge", "the Gardeners' Yard", "the Groundskeepers' Shed", "the Park Office"],
        "Gardeners in green aprons lean on rakes outside a small timber lodge and one of them sorts tools while another waters the bedding plants."),
      v("lawn", "leisure", "public", 1, ["the Great Lawn", "the Pond Lawn", "the Picnic Green", "the Sunny Meadow"],
        "Families spread blankets on the wide lawn and children kick a ball while old men doze on benches beneath the spreading chestnut trees."),
      v("bandstand", "leisure", "public", 2, ["the Bandstand", "the Music Rotunda", "the Sunday Stage", "the Iron Rotunda"],
        "A small brass band plays under an iron canopy on Sunday afternoons while listeners sit on folding chairs and tap their feet to the tune."),
      v("kiosk", "market", "public", 3, ["the Ice Kiosk", "the Lemonade Kiosk", "the Pond Cafe", "the Bun Stand"],
        "A painted kiosk beside the pond sells ices and lemonade through a hatch and a short line of children wait with coins in their fists."),
    ],
  },
  wall: {
    streets: ["the Wall Road", "Rampart Way", "the Battlement Walk", "Gatehouse Lane", "Razor Row"],
    street_look: "A towering grey wall topped with wire runs along one side of the road and searchlights sweep the dark ground beyond it.",
    venues: [
      v("gate", "work", "public", 1, ["the Main Gate", "the Gate Inspection Yard", "the Gatehouse", "the Checkpoint"],
        "Guards in heavy coats check every cart and traveller at the single gate and a barrier arm rises and falls with a loud clank."),
      v("tower", "civic", "public", 1, ["the Watchtower", "the Sentinel Tower", "Tower Four", "the Lookout"],
        "A concrete watchtower looks out over the approaches where a sentry sweeps a pair of binoculars across the horizon and a radio crackles beside him."),
      v("brazier", "leisure", "public", 2, ["the Sentries' Brazier", "the Night Watch Hut", "the Gate Canteen", "the Guards' Stove"],
        "Off-duty guards gather around a glowing iron stove in a low hut to drink tea and play cards between their watches."),
      v("cells", "lockup", "private", 3, ["the Gate Cells", "the Wall Cells", "the Interrogation Rooms", "the Detention Hut"],
        "A row of bare concrete cells behind the gatehouse holds smugglers and runaways until the captain has time to decide what to do with them."),
    ],
  },
};

/** What each tower room is for. */
const ROOM_USE: Record<string, SpotUse> = {
  penthouse: "home", suite: "home", her_room: "home", servants_hall: "home", storeroom: "lockup",
  concourse: "market", promenade: "leisure", brothel_floor: "leisure", club_floor: "leisure", arcade_hall: "leisure",
  dairy_floor: "work", farmyard_floor: "work", nursery_floor: "work", cellblock_floor: "lockup",
  spa_floor: "leisure", clinic_floor: "care", pit_floor: "leisure", schoolroom_floor: "civic", barracks_floor: "civic", stage: "leisure",
};
/** The ELSEWHERE entries that are somewhere inside the tower. The rest are downtown. */
const TOWER_ELSEWHERE = new Set(["schoolroom_floor", "barracks_floor", "stage", "storeroom"]);

/* ── building the list ────────────────────────────────────────────────────────────────────── */

interface Built {
  spots: Spot[];
  byId: Map<string, Spot>;
  adj: Map<string, string[]>;
}
const CACHE = new WeakMap<SaveState, { sig: string; built: Built }>();

function seedOf(s: SaveState): string { return String(s.story?.seed ?? s.id); }

function signature(s: SaveState): string {
  const ds = cityOf(s).districts.map((d) => `${d.id}:${d.kind}:${d.level}`).join(",");
  const fs = Object.entries(s.arcology.facilities ?? {}).filter(([, f]) => (f?.level ?? 0) > 0).map(([k]) => k).sort().join(",");
  return `${seedOf(s)}|${ds}|${fs}`;
}

/** A position along the whole run of plots, so same-kind districts take different names. */
function linear(ring: number, slot: number): number {
  let n = 0;
  for (let r = 0; r < ring; r++) n += RINGS[r].slots;
  return n + slot;
}

function towerRooms(s: SaveState): PlaceDef[] {
  const open = openPlaces(s);
  const extra = ELSEWHERE.filter((p) => TOWER_ELSEWHERE.has(p.id) && (!p.facility || (s.arcology.facilities[p.facility]?.level ?? 0) > 0));
  const seen = new Set<string>();
  return [...open, ...extra].filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

function build(s: SaveState): Built {
  const city = cityOf(s);
  const seed = seedOf(s);
  const spots: Spot[] = [];
  const byId = new Map<string, Spot>();
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (a === b) return;
    (adj.get(a) ?? adj.set(a, new Set()).get(a)!).add(b);
    (adj.get(b) ?? adj.set(b, new Set()).get(b)!).add(a);
  };
  const add = (sp: Spot) => { spots.push(sp); byId.set(sp.id, sp); };

  const built = city.districts.filter((d) => d.kind !== "vacant");
  const at = new Map(built.map((d) => [`${d.ring}:${d.slot}`, d]));

  for (const d of built) {
    const kind = d.kind as DistrictKind;
    const def = KINDS[kind];
    const lin = linear(d.ring, d.slot);
    const pickName = (salt: string, names: string[]) => rng(`${seed}:${salt}`).shuffle([...names])[lin % names.length];
    add({
      id: d.id, name: pickName(`street:${kind}`, def.streets), kind: "street", district: d.id, district_kind: kind,
      use: "street", look: def.street_look, privacy: "public",
    });
    const level = Math.max(1, d.level);
    for (const t of def.venues) {
      if (t.min > level) continue;
      const id = `v-${d.id}-${t.key}`;
      add({ id, name: pickName(`venue:${kind}:${t.key}`, t.names), kind: "venue", district: d.id, district_kind: kind, use: t.use, look: t.look, privacy: t.privacy });
      link(d.id, id);
    }
  }

  // Rooms of the tower hang off the spire's street.
  const core = built.find((d) => d.id === "d-core");
  for (const p of towerRooms(s)) {
    const id = `room-${p.id}`;
    add({
      id, name: p.name, kind: "room", district: "d-core", district_kind: "spire",
      use: ROOM_USE[p.id] ?? "home", look: p.look, privacy: p.privacy, place: p.id,
    });
    if (core) link("d-core", id);
  }
  if (!byId.has("room-penthouse")) {
    const p = PLACE_BY_ID.penthouse;
    add({ id: "room-penthouse", name: p.name, kind: "room", district: "d-core", district_kind: "spire", use: "home", look: p.look, privacy: p.privacy, place: p.id });
    if (core) link("d-core", "room-penthouse");
  }

  // Streets: beside, inward, outward. Vacant plots are walked past.
  const frac = (ring: number, slot: number) => slot / RINGS[ring].slots;
  const nearestOn = (ring: number, from: { ring: number; slot: number }) => {
    const f = frac(from.ring, from.slot);
    let best: (typeof built)[number] | undefined, bestD = Infinity;
    for (const c of built) {
      if (c.ring !== ring) continue;
      const g = Math.abs(frac(ring, c.slot) - f);
      const dd = Math.min(g, 1 - g);
      if (dd < bestD - 1e-9) { best = c; bestD = dd; }
    }
    return best;
  };
  for (const d of built) {
    if (d.ring === 0) continue;
    const n = RINGS[d.ring].slots;
    for (const dir of [1, -1]) {
      let j = d.slot;
      for (let i = 1; i < n; i++) {
        j = (j + dir + n) % n;
        const o = at.get(`${d.ring}:${j}`);
        if (o) { link(d.id, o.id); break; }
      }
    }
    for (let r = d.ring - 1; r >= 0; r--) {
      const o = nearestOn(r, d);
      if (o) { link(d.id, o.id); break; }
    }
    if (d.ring < RINGS.length - 1) {
      const o = nearestOn(d.ring + 1, d);
      if (o) link(d.id, o.id);
    }
  }

  const out = new Map<string, string[]>();
  for (const sp of spots) out.set(sp.id, [...(adj.get(sp.id) ?? [])].sort());
  return { spots, byId, adj: out };
}

function builtFor(s: SaveState): Built {
  const sig = signature(s);
  const hit = CACHE.get(s);
  if (hit && hit.sig === sig) return hit.built;
  const built = build(s);
  CACHE.set(s, { sig, built });
  return built;
}

/* ── the public face ──────────────────────────────────────────────────────────────────────── */

/** Every spot in the city as it stands now: one street per built district, the venues inside each
 *  (two to four by the district's kind and level), and the rooms of the tower that exist. Derived
 *  from engine/city's districts and data/places; never stored. Stable ids. Cached per city state. */
export function spotsOf(s: SaveState): Spot[] { return builtFor(s).spots; }
export function spotById(s: SaveState, id: string): Spot | undefined { return builtFor(s).byId.get(id); }
/** The spots you can walk straight to from here. A venue or room adjoins its district's street;
 *  a street adjoins its venues and the streets of the plots beside it on its ring and the nearest
 *  plots on the rings inside and outside it. Vacant plots are skipped over, never stood in. */
export function neighbours(s: SaveState, id: string): Spot[] {
  const b = builtFor(s);
  return (b.adj.get(id) ?? []).map((n) => b.byId.get(n)!).filter(Boolean);
}
/** Shortest path of spot ids from a to b, both included; [] if there's none. */
export function routeBetween(s: SaveState, a: string, b: string): string[] {
  const g = builtFor(s);
  if (!g.byId.has(a) || !g.byId.has(b)) return [];
  if (a === b) return [a];
  const prev = new Map<string, string>([[a, a]]);
  const queue = [a];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const n of g.adj.get(cur) ?? []) {
      if (prev.has(n)) continue;
      prev.set(n, cur);
      if (n === b) {
        const path = [b];
        for (let p = b; p !== a;) { p = prev.get(p)!; path.push(p); }
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return [];
}
/** Minutes on foot along that path: 3 inside a district, 12 for each district crossed. Two spots
 *  in one district are 3 apart however they connect; no route (or an unknown id) is 0. */
export function minutesBetween(s: SaveState, a: string, b: string): number {
  if (a === b) return 0;
  const g = builtFor(s);
  const sa = g.byId.get(a), sb = g.byId.get(b);
  if (!sa || !sb) return 0;
  if (sa.district === sb.district) return 3;
  const path = routeBetween(s, a, b);
  let m = 0;
  for (let i = 1; i < path.length; i++) m += g.byId.get(path[i - 1])!.district === g.byId.get(path[i])!.district ? 3 : 12;
  return m;
}
/** The spots in one district plot, its street first. */
export function spotsIn(s: SaveState, districtId: string): Spot[] {
  return builtFor(s).spots.filter((x) => x.district === districtId);
}
/** Where the player starts and is put back to: the penthouse room. */
export const HOME_SPOT = "room-penthouse";
