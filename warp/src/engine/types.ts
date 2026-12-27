/**
 * WARP — the world model.
 *
 * Warp is Free Cities' arcology, rebuilt on Weft's engine. The name is the other half of the
 * loom: the warp is the set of threads held under tension on the frame, and the weft is what gets
 * woven through them. The arcology, its economy, its doctrine and its facilities are the frame.
 * The people are what happens on it.
 *
 * ── WHAT CHANGED FROM THE THING THIS REPLACES ────────────────────────────────────────────────
 *
 * The old game stored `devotion` and `trust` as the primitives of a person: two integers in
 * [-100, 100] that every scene, every job, every event read and wrote directly. Everything a
 * character felt was a threshold on those two numbers, and everything that happened to them was a
 * number added to one of them. That is a cheap and very legible model, and it has one fatal
 * property: it cannot tell the difference between a woman who complies because she has decided
 * her life is here and a woman who complies because the alternative is the cellblock. Both read
 * `devotion: 60`. Feed them the same week and they behave identically.
 *
 * Here, devotion and trust are not stored. They are READ (see engine/obedience.ts) off a nervous
 * system — Weft's relaxation kernel — plus what the person remembers, what they are attached to,
 * what they fear, and what they have been given or had taken. The two women above have different
 * `bond` and `fear` accumulators, different memories, and different resting points, so removing
 * the pressure moves one and collapses the other. Same displayed number, different physics under
 * it, and the difference shows up in play within a fortnight.
 *
 * Every other pregmod system survives: the body in detail, the week cycle, the facilities and
 * their managers, the doctrines, the rules engine, the markets, gestation and genetics, the
 * arcology's economy and its neighbours. What does not survive is the passage tree they were
 * written in, and the two dials at the bottom.
 */

/* ────────────────────────────────────────────────────────────────────────────────────────────
 * PART 1 — PEOPLE
 * ──────────────────────────────────────────────────────────────────────────────────────────── */

export type Pronouns = "she/her" | "he/him" | "they/them";

/** Anatomy, held plainly. A body is not a score; the scores are read off it. */
export interface Body {
  height_cm: number;
  weight_kg: number;
  /** −100 (skeletal) … 0 (average) … +100 (immobile). Diet and drugs move it; it moves health. */
  weight: number;
  /** −100 … +100 lean muscle. Negative is atrophy. */
  muscle: number;
  /** 0–100 raw facial quality before anything else is applied. Symmetry, bone, youth. */
  face: number;
  /** How the face reads: what the surgery did to it, if anything. */
  face_shape: "masculine" | "androgynous" | "normal" | "cute" | "sensual" | "exotic";
  /** Milliliters per breast. 0 = flat. Implants are recorded separately so purists can tell. */
  boobs: number;
  boob_implant: number;
  nipples: "tiny" | "cute" | "puffy" | "inverted" | "partially inverted" | "huge" | "flat" | "fuckable";
  areolae: 0 | 1 | 2 | 3 | 4;
  butt: number;          // 0–10 scale, the old game's, because it is a good scale
  butt_implant: number;
  hips: -2 | -1 | 0 | 1 | 2 | 3;
  waist: number;         // −100 (hourglass) … +100 (masculine)
  shoulders: -2 | -1 | 0 | 1 | 2;
  /** Genitals. Absence is `null`, never 0 — a surgically absent organ and a small one are not
   *  the same fact and the prose has to be able to say so. */
  vagina: number | null;   // 0 (virgin/tight) … 10 (ruined)
  vagina_lube: 0 | 1 | 2;
  clit: number;            // 0–5
  labia: 0 | 1 | 2 | 3;
  hymen: boolean;
  /** The original's scale: 1 tiny … 10 awe-inspiring, 11–30 hyper. See engine/genitals for the
   *  words and the centimetres. */
  dick: number | null;
  /** Foreskin, on its own scale, because circumcision is a state you can be put into and the art
   *  pack has a whole parallel set of layers for it. null when there is nothing to have one. */
  /** An inflatable implant: she gets hard on command at any size. */
  penile_implant?: boolean;
  foreskin: number | null;
  /** 1 vestigial … 9 monstrous, 10+ hyper (the original runs to 125). */
  balls: number | null;
  /** The sack, on the balls' scale. 0 means the testicles are internal. Smaller than the balls is
   *  an overfilled, painful scrotum; bigger is a loose, dangling one. Stretches as they grow. */
  scrotum?: number;
  /** Cut: she still cums, but nothing in it can get anyone pregnant. Separate from the prostate. */
  vasectomy?: boolean;
  prostate: 0 | 1 | 2 | 3;
  anus: number;            // 0–4
  feet?: Feet;
  /** Lactation: 0 none, 1 induced, 2 natural. `milk_week` counts how long it has run. */
  lactation: 0 | 1 | 2;
  lactation_weeks: number;
  /** Belly volume in cc from all causes, derived each week (pregnancy, implant, fluid, food). */
  belly: number;
  belly_implant: number;
  belly_sag: number;
  /** Appearance surface — freely rewritten as clothes, grime and injuries change. */
  skin: string;
  hair_color: string;
  hair_length: number;   // cm
  hair_style: string;
  pubic_hair: "hairless" | "waxed" | "in a strip" | "neat" | "bushy" | "very bushy";
  eye_color: string;
  eyes: "normal" | "nearsighted" | "blind" | "prosthetic";
  ears: "normal" | "hard of hearing" | "deaf" | "prosthetic";
  voice: 0 | 1 | 2 | 3;  // 0 mute, 1 deep, 2 normal, 3 high
  /** What her voice was before it was cut out, so restoring it gives her own back. */
  voice_before?: 1 | 2 | 3;
  teeth: "normal" | "crooked" | "gapped" | "fixed" | "removable" | "pointy" | "baleen";
  /** Everything permanent that was done TO this body, as sentences. The narrator reads these; no
   *  code branches on the strings, so a mod can add a procedure without touching an enum. */
  marks: { kind: "tattoo" | "scar" | "brand" | "piercing" | "implant" | "prosthetic"; where: string; what: string; week: number }[];
  /** Bedrock look, set once. Only permanent bodily events append; the engine never rewrites it. */
  appearance_facts: string;
  /** Permanent grown changes: real ears, a tail, scales. See engine/fleshcraft. */
  traits?: string[];
  /** What makes her look like nobody else: freckles, a beauty mark, two eye colours. Rolled once
   *  from her id. See engine/features. */
  features?: import("./features").Feature[];
  /** Her colouring before any gene program touched it (engine/genome), so it can be given back. */
  born?: { skin: string; hair_color: string; eye_color: string };
  /** Current presentation: clothes, grime, visible state. Rewritten freely. */
  appearance_now: string;
  /** The exact words that drew this person's portrait, reused verbatim so a diffusion model
   *  returns the same face instead of a cousin. See lib/diffusion. */
  visual_signature?: string;
  portrait_url?: string;
  portrait_seed?: number;
}

/** Her feet, in more detail than the original kept, because they are something you can use. */
export interface Feet {
  /** EU shoe size. 34 is dainty, 38 average, 42+ big. */
  size: number;
  arch: "flat" | "normal" | "high";
  /** What the bottoms of them are like: pampered, ordinary, or worn hard. */
  soles: "soft" | "normal" | "calloused";
  /** 0 not at all … 3 hopelessly. */
  ticklish: 0 | 1 | 2 | 3;
  /** Toenail colour, or "bare". Set at the salon. */
  toenails: string;
  /** Achilles tendons cut: she cannot stand flat and walks only in heels, or crawls. */
  heels_clipped: boolean;
  /** Anklets, toe rings. Cosmetic, read by the narrator. */
  jewelry: string[];
  /** Which toe is longest: Egyptian (big toe, then each shorter), Greek (second toe longest),
   *  Roman (first three about even), Germanic (big toe long, the rest even), Celtic (second long,
   *  third short). Set once from her id; the art and the narrator both read it. */
  shape?: "egyptian" | "greek" | "roman" | "germanic" | "celtic";
  width?: "narrow" | "average" | "wide";
}

/** The cosmetic layer: what the salon and the wardrobe can change without surgery. */
export interface Look {
  /** Hue shift applied to everything she wears, in degrees. 0 keeps the garment's own colours. */
  clothes_hue?: number;
  /** Lipstick colour as a hex, or undefined for her own. */
  lips?: string;
  glasses?: boolean;
  /** Animal ears, as a costume piece. */
  ears?: "cat" | "fox" | "cow" | "elf";
  tail?: "cat" | "fox" | "cow";
}

/** The nervous system. Ported wholesale from Weft's kernel — see KERNEL.md §2.
 *  One scalar, `relaxation`, and the entourage that shapes how it moves. */
export interface Psyche {
  relaxation: number;        // −10 clenched … +10 open
  capacity: number;          // −6 … +6 resting point; relaxation drifts here
  capacity_born: number;     // what they arrived with; never written again
  recovery: number;          // 0.01 … 0.45 drift rate per tick
  braced_run: number;
  settled_run: number;
  consecutive_clenched: number;
  open_run: number;
  prev_relaxation: number;
  discharge_lift: number;
  state: "intact" | "fracturing" | "broken";
  break_mode?: "dissociative" | "fawning" | "mirror" | "fractured";
  mood: string;
  active_states: string[];       // emotions currently held ("dread of the cellblock")
  state_ages: Record<string, number>;
  /** Arousal is its own axis and always was — the old game called it `energy`. Kept, because a
   *  drugged body and a frightened body are different things and the kernel must not conflate
   *  them. 0–100. */
  arousal: number;
  /** Sexual appetite conditioning, 0–100: how much this body has been trained to want. */
  libido: number;
}

/** Who they are, in words. The narrator's whole picture of a person comes from this. */
export interface Persona {
  /** Parts of her the player set, which nothing in the game changes until the player lets go. See engine/locks. */
  set_by_you?: string[];
  background: string;             // bedrock: who they fundamentally are, before you
  life_history: string;           // accreted: what has happened since, folded in over time (engine/growth)
  /** The one thing about her nobody else in the house has, shown as something she does. */
  signature?: string;
  /** The week her personality and voice were last rewritten from what has happened to her. */
  grown_week?: number;
  /** Which version of the reading wrote her; an older one is read again. See engine/growth. */
  grown_v?: number;
  /** Two or three short ordinary exchanges with the owner, in her voice, at the length real talk
   *  runs. Shown to the narrator instead of a list of quirks. */
  exchanges?: { you: string; her: string }[];
  /** Who she is, as two or three paragraphs of continuous prose written in the rhythm she talks
   *  in. Shown to the narrator in place of the trait and voice fragments. See engine/likeness. */
  portrait?: string;
  /** Short things she has done, told with no quotation marks. Two are shown a scene, rotating. */
  anecdotes?: string[];
  /** The week and version of the reading that wrote the portrait; a newer reading of her (growth)
   *  or a newer version writes it again. */
  portrait_week?: number;
  portrait_v?: number;
  /** Her own wording for the written game's stock lines, in the register she was in when they
   *  were written. Used only while she's still in that register. See engine/voice. */
  own_lines?: { reg: string; lines: Partial<Record<string, string[]>> };
  /** What she does with her own time, when she has any: things she does, not things she likes.
   *  See engine/ownlife. */
  interests?: string[];
  /** What she wants for herself in the long run, past this week and this scene. See engine/ownlife. */
  goals?: string[];
  /** The original's behavioural flaw or quirk, and how worn down the flaw is. See data/behavior. */
  behavior?: { flaw?: string; quirk?: string; worn?: number };
  /** What she's good at besides sex. See engine/character. */
  talents?: string[];
  /** One of her traits has been given some grain (engine/character); done once. */
  grain?: boolean;
  /** Which version of engine/ownlife's tables (or of the model's brief) wrote the two above. */
  own_v?: number;
  core_traits: string[];          // things their hands do, written so a scene could show it
  values: string[];
  speech_pattern: string;
  /** The player wrote speech_pattern themselves, so it wins over the generated voice. */
  speech_own?: boolean;
  voice?: {
    diction?: string;
    syntax?: string;
    rhythm?: string;
    tics?: string[];
    never_says?: string[];
    agenda?: string;
    example_lines?: string[];
  };
  attachment: {
    style: "secure" | "anxious" | "avoidant" | "disorganized";
    under_threat: string;
    soothed_by: string;
  };
  /** 0–1: how much other people's experience registers as MATTERING. Orthogonal to relaxation —
   *  calm is not care. A low-conscience slave is not broken, she is cold, and a low-conscience
   *  owner is the game's default assumption. */
  conscience: number;
  intelligence: "impaired" | "slow" | "average" | "sharp" | "brilliant";
  education: number;              // 0–100 formal schooling
  /** Standing interests that make a person between plot beats. Surfaced sparingly. */
  texture: string[];
  /** Who they can want at all — a hard gate, not a preference. */
  attracted_to: "women" | "men" | "anyone" | "no one";
  /** Conditioned desire: what their world trained them to find attractive. Drives first reads. */
  taste: string;
  /** The paraphilias and fetishes the old game modelled as a single enum, kept as a set with
   *  strengths, because people are not one thing. Strength runs the base game's scale: 10+ enjoys,
   *  60+ likes, 95+ loves, and past 100 it stops being a preference and becomes a paraphilia. */
  fetishes: { name: string; strength: number; known: boolean }[];
  /** A paraphilia she has actually crossed into — the fetish that stopped being optional. */
  paraphilia?: string;
  /** The good half of a specific taste, and the thing she will not do gladly. Both from the base
   *  game's lists, both discoverable rather than displayed. */
  quirk?: { id: string; known: boolean };
  flaw?: { id: string; known: boolean; worn: number };
  /** Which hole she would pick if it were up to her, and whether you have worked that out. */
  preferred_hole?: { hole: string; known: boolean };
  /** 0–1 sociability; drives rumour spread and who starts conversations in a facility. */
  gregariousness: number;
  /** The five usual axes, rolled once. See engine/speech. */
  temperament?: import("./speech").Temperament;
  /** How she talks, in numbers, rolled once from her id and who she is. See engine/speech. */
  speech?: import("./speech").SpeechDials;
  /** How she is with the truth and with people: how readily she lies, how sure she is, the rule of
   *  ordinary talk she breaks, how she works people. Rolled once. See engine/tack. */
  dealing?: import("./tack").Dealing;
}

/** Trained capability. 0–100 each; the old game's three-tier bands are read off these. */
export interface Skills {
  oral: number;
  vaginal: number;
  anal: number;
  penetrative: number;
  whoring: number;
  entertainment: number;
  combat: number;
  /** Management skill per manager post — earned by holding the post, and the reason a Head Girl
   *  is not interchangeable with the next body you own. */
  management: Record<string, number>;
}

export interface Injury {
  what: string;
  severity: "minor" | "notable" | "grave";
  week: number;
  healed_week?: number;
}

/** Physical condition, drugs, and what medicine is doing about it. */
export interface Health {
  /** −100 (dying) … +100 (peak). The only number in here the player sees by default. */
  health: number;
  /** Short-term: the body's tank. Restored by rest, drained by every assignment. 0–100. */
  energy: number;
  /** Long-term wear that rest does not fix — the reason a decade in the arcade is not reversible. */
  attrition: number;
  illness: 0 | 1 | 2 | 3 | 4 | 5;
  /** Standing prescriptions. Each is a data-driven regimen (see data/drugs). */
  drugs: string[];
  curatives: 0 | 1 | 2;
  aphrodisiacs: 0 | 1 | 2 | 3;
  /** Chemical dependence, 0–100, earned by weeks on aphrodisiacs or worse. */
  addiction: number;
  injuries: Injury[];
  /** Sore from what was put in her, until this week, by hole. See engine/fit. */
  sore?: Partial<Record<"vagina" | "anus" | "throat", number>>;
  /** Weeks left of surgical recovery; blocks assignments while it runs. */
  recovery_weeks: number;
  diet: "healthy" | "restricted" | "fattening" | "muscle building" | "slimming" | "cleansing" | "XX" | "XY" | "XXY";
}

/** A fetus. Genetics are real here — the child is a function of two people, not a die roll. */
export interface Fetus {
  id: string;
  week: number;                 // gestational age
  father_id: string | null;     // null = unknown or bought sperm
  mother_id: string;
  genes: GeneRecord;
  sex: "XX" | "XY";
  viable: boolean;
  /** Set when the pregnancy is being carried in a tank instead of a person. */
  incubator?: boolean;
  /** The owner's. The owner has no person record, so father_id can't say so. */
  by_owner?: boolean;
}

/** The heritable record. Deliberately small: enough that a child resembles its parents in the
 *  ways the fiction actually notices, and not a genome simulator. */
export interface GeneRecord {
  height_cm: number;
  face: number;
  boobs: number;
  butt: number;
  hips: number;
  waist: number;
  skin: string;
  hair_color: string;
  eye_color: string;
  intelligence: number;       // −3…+3 offset from the mean
  fertility: number;          // 0–100 potential
  /** Named conditions carried forward — the old game's gene pool, kept as strings so the data
   *  table owns the meaning. */
  conditions: string[];
}

export interface Womb {
  /** 0–100 how readily this body conceives. Age, health and drugs all move it. */
  fertility: number;
  /** Where in the cycle they are, in days. Ovulation is a fact, not a coin flip. */
  cycle_day: number;
  fertile_known: boolean;
  fetuses: Fetus[];
  /** Weeks pregnant, derived from the oldest fetus. Kept for cheap reads. */
  weeks: number;
  /** Where the womb is, if there is one: "natal" behind a natural pussy, "anal" implanted and
   *  opening into her rectum (the original's anal pregnancy surgery), or "none". A built pussy has
   *  no womb behind it. Older saves derive it; see hasWomb. */
  uterus?: "natal" | "anal" | "none";
  /** Contraception and control. */
  contraceptives: boolean;
  sterile: boolean;
  /** Births and losses, counted for the life-record and for the doctrines that care. */
  births: number;
  miscarriages: number;
  abortions: number;
  /** Who fathered how many. The lineage view reads this. */
  sired_by: Record<string, number>;
  /**
   * How many times she has been exposed, ever. Not a stat anybody looks at — it is what makes the
   * conception roll a ROLL. The seed for that roll is the week and her id, which is stable and
   * reproducible and, if it were the whole seed, would give every exposure in a week an identical
   * result: one scene on Tuesday and four more after it would all come out the same way, because
   * they would all be the same number. Counting exposures moves the stream on by one each time,
   * so a busy week is genuinely five chances rather than one answer repeated five times.
   *
   * Optional because saves written before it existed do not have it; every read defaults to 0.
   */
  exposures?: number;
}

/** What this person is FOR, in the arcology's terms. */
export type Assignment =
  | "rest" | "please you" | "fucktoy" | "house servant" | "whore" | "public servant"
  | "classes" | "get treatment"
  // facility work
  | "work in the brothel" | "serve in the club" | "work in the dairy" | "work as a farmhand"
  | "be confined in the arcade" | "be confined in the cellblock" | "rest in the spa"
  | "get treatment in the clinic" | "learn in the schoolroom" | "work as a servant"
  | "be your Concubine" | "live with your Head Girl" | "be the Wardeness" | "be the Madam"
  | "be the DJ" | "be the Nurse" | "be the Schoolteacher" | "be the Attendant"
  | "be the Stewardess" | "be the Milkmaid" | "be the Farmer" | "be the Matron"
  | "be your Head Girl" | "be your agent" | "guard you" | "recruit girls" | "fight in the pit"
  | "be an idol" | "work in an office" | "be your secretary";

/** The bond ledger — the accumulators devotion and trust are read off. Nothing here is displayed
 *  raw; obedience.ts turns them into the two numbers a player recognises. See that file for why
 *  they are separate. */
export interface Bond {
  /** Earned attachment to the owner: kindness, safety, being chosen, being kept. Slow up, slow
   *  down. This is the half that survives the pressure being removed. */
  bond: number;        // −100 … +100
  /** Coerced compliance: what fear of consequence buys. Fast up, and it DECAYS FAST when the
   *  pressure stops, which is the entire point of holding it separately. */
  fear: number;        // 0 … 100
  /** What has been done that they have not forgiven. Feeds break risk and flight risk. */
  resentment: number;  // 0 … 100
  /** Belief that their situation can improve. The old game had nothing for this; it is what makes
   *  a promise worth making and a broken one worth something. */
  hope: number;        // 0 … 100
  /** Weeks since anything the person counts as good happened to them from the owner's hand. */
  weeks_since_kindness: number;
  /** Weeks since anything they count as cruelty. */
  weeks_since_cruelty: number;
  /** Spoiling: indulgence with nothing asked back, 0–100. Discipline takes it down. See engine/compliance. */
  indulged?: number;
  /** The reading, cached each tick so the UI and prompts do not recompute it forty times a frame. */
  read: { devotion: number; trust: number; label: string };
}

/** WHERE SHE STANDS WITH YOU — the ladder, and the thing at the top of it.
 *
 *  `dominion` is the axis nothing else in this genre models: −100 is you deciding everything,
 *  +100 is her deciding everything, and it moves by what you actually do when she asks for
 *  something. Past the top of it the game inverts and she is the one running the arcology.
 *  See engine/romance.ts. */
export interface Romance {
  standing: "property" | "favourite" | "kept" | "courted" | "betrothed" | "wife" | "keeper";
  since_week: number;
  /** −100 (you decide) … +100 (she decides). */
  dominion: number;
  /** Rites performed, by id — the theatrics, and the gate on the next rung. */
  rites: string[];
  /** What she has asked for that you granted, and what you refused. Both are remembered. */
  granted: number;
  refused: number;
  /** She is the only one you touch. Costs you every other body in the household. */
  exclusive?: boolean;
  /** Set at the wedding: what she is called now, and what you promised. */
  vow?: string;
}

export interface Person {
  pursuit?: import("./pursuits").Pursuit;
  id: string;
  name: string;
  surname?: string;
  slave_name?: string;      // the name you gave them, if you renamed them
  pronouns: Pronouns;
  age: number;
  birth_week: number;       // world week they were born, when known — otherwise derived from age
  inherited?: GeneRecord; // Preserved at birth for maturation and family history.
  physical_age: number;     // diverges from `age` under age-altering treatment
  origin: {
    nationality: string;
    race: string;
    career: string;         // what they did before
    background: string;     // how they ended up here, one line
    acquired_week: number;
    acquired_how: string;
    /** Years a slave before this owner; −1 born to it. Rolled once. See engine/seasoned. */
    slave_years?: number;
    /** Where she's from in the world as it is now: an Old World region or a Free City, never a
     *  country that's gone. `nationality` stays behind the scenes for her name, face and language.
     *  Rolled once (engine/origins). */
    from?: string;
    /** How she came out of it. */
    how?: "war" | "escapee" | "refugee";
  };
  body: Body;
  psyche: Psyche;
  persona: Persona;
  skills: Skills;
  health: Health;
  womb: Womb;
  bond: Bond;
  assignment: Assignment;
  facility?: string;            // facility id when assigned to one
  /** Standing orders exemptions — the rules engine skips a person flagged here. */
  /** WHERE SHE WAS BEFORE SOMEBODY PULLED HER OUT.
   *
   *  Set when a standing order moves her somewhere for her own good, and cleared when she goes
   *  back. Without it the safety rules are a one-way door: the default "nobody breaks on my watch"
   *  order moved a fracturing woman to the spa, and nothing in the game ever moved her out again,
   *  so a household drifted into the spa one woman at a time, earned nothing, and bankrupted the
   *  arcology by about week eighty with no visible cause. */
  pulled_from?: { facility?: string; assignment: Assignment; week: number };
  rules_exempt: boolean;
  rules_applied: string[];      // ids of rules that touched them last week, for the report
  /** Legal status. `indenture` counts down; a freed person leaves the roster and enters the
   *  citizen registry, where they still exist and still remember you. */
  status: "owned" | "indentured" | "free" | "sold" | "dead";
  indenture_weeks?: number;
  exit_week?: number;
  exit_note?: string;
  /** Who she was born to, when she was born in the arcology. `owner`: the owner is her father. */
  parents?: { mother?: string; father?: string; owner?: boolean };
  /** Freed and living in your city: where, doing what, and how she feels about you. See engine/freed. */
  free_life?: import("./freed").FreeLife;
  /** How she may speak to you, if you've said. Unset: as a slave, unless her standing says
   *  otherwise. See voice.ts latitudeOf. */
  latitude?: "slave" | "latitude" | "free";
  clothes: string;
  collar: string;
  shoes: string;
  /** Stockings, if any: "short stockings" or "long stockings". */
  legwear?: string;
  /** How she is made up and dressed beyond the garments themselves. */
  look?: Look;
  chastity: { vagina: boolean; anus: boolean; penis: boolean };
  /** What the owner pays her a week to spend as she likes, and what she has of it (engine/allowance). */
  allowance?: number;
  purse?: number;
  /** Money. Per-person accounting is what makes the ledger legible. */
  economics: {
    price_paid: number;
    weeks_owned: number;
    income_last_week: number;
    income_lifetime: number;
    upkeep_last_week: number;
    upkeep_lifetime: number;
    customers_last_week: number;
  };
  /** Prestige and porn — reputation attaches to a person, not only to the arcology. */
  fame: { prestige: 0 | 1 | 2 | 3; why: string; porn_fame: number; porn_focus: string };
  /** Photographic redraws of her feet, from an image model. See lib/imagegen. */
  feet_photos?: { model: string; week: number; top?: string; sole?: string; side?: string; error?: string };
  /** Photo portraits redrawn from her drawing by the image model. See lib/portrait. */
  photo_portrait?: { model: string; week: number; face?: string; body?: string; error?: string };
  /** One of the hand-written unique slaves, by id. See data/heroes. */
  hero?: string;
  /** What you told her about how you are to be treated, and (when she owns you) her rules for you. See engine/agreements. */
  agreements?: import("./agreements").Agreement[];
  /** Her own rules where they differ from the house rules (engine/houserules). */
  rules?: import("./houserules").PersonRules;
  /** Things she's told the owner that aren't so, and whether each has come out. See engine/tack. */
  lies?: import("./tack").Lie[];
  /** How she is with particular people, other slaves or anyone outside, kept between scenes. See engine/manner. */
  manner?: import("./manner").Manner[];
  /** The last thing she did wrong, for the week and for punishing. See engine/compliance. */
  misbehaved?: { week: number; what: string; kind: string };
  /** How she and the player do things, settled over many scenes: rituals, the way they talk, what
   *  always happens. Kept, so a scene doesn't reset to a stranger's version of them (engine/ways). */
  ways?: { text: string; week: number }[];
  /** What's on her body right now, and the last thing it did (engine/marks). */
  stains?: import("./marks").Mark[];
  beat?: { kind: import("./marks").BeatKind; n: number };
  /** What she woke up with this week (engine/alive). */
  today?: { week: number; text: string };
  /** Gene treatments under way. See engine/fleshcraft. */
  growing?: import("./fleshcraft").Growing[];
  /** When she's been an idol. See engine/idols. */
  idol?: import("./idols").Idol;
  /** Everything the week counted, so the report can say what actually happened to them. */
  counters: Record<string, number>;
  /** Everything that has been done to her, counted by act. The report, the fetish discovery and
   *  her own asks all read this — a woman who has been in the arcade four hundred times is not the
   *  same person as one who has been in it twice, and nothing else in the record says so. */
  acts?: Record<string, number>;
  /** Firsts, with the week. A first is a different event from the four hundredth and the engine
   *  should be able to tell you when it was. */
  firsts?: Record<string, number>;
  /** Where she stands with you, and who is deciding. See engine/romance.ts. */
  romance?: Romance;
  /** Where she sleeps and what's in it. See engine/rooms.ts. */
  room?: import("./rooms").Room;
  /** The arcology she governs for you, by power id. See engine/governor.ts. */
  governs?: string;
  /** Set when the person is a background body — a Fuckdoll, a tank subject, or one of the many
   *  in a facility nobody is looking at. They still get a full nervous system (it is arithmetic
   *  and free); they do not get described in the prompt. See KERNEL.md on LOD. */
  central: boolean;
  /** Weft's paging flag: a cold character whose card is out of the cached prefix. */
  paged?: boolean;
}

/* ────────────────────────────────────────────────────────────────────────────────────────────
 * PART 2 — MEMORY AND THE SOCIAL FABRIC
 * Lifted from Weft with the names kept, because the two engines have to agree on these or
 * nothing ports.
 * ──────────────────────────────────────────────────────────────────────────────────────────── */

export type MemorySource = "lived" | "told" | "overheard" | "inferred" | "trained";

export interface EpisodicMemory {
  id: string;
  content: string;
  week: number;
  importance: number;         // 0–10
  charge: "warm" | "cold" | "sharp" | "dull" | "bright";
  decay: number;              // 0–1; below 0.25 the detail is gone and only gist remains
  source: MemorySource;
  where?: string;
  who?: string[];
  /** Set when this memory is one of the ones that made the person. Never decays. */
  core?: boolean;
  /** The same thing, filed again: how many times, and the last week it happened. */
  times?: number;
  last_week?: number;
  /** Several memories condensed into this one (engine/condense): it weighs in the bank's tilt as
   *  much as they did together. */
  weight?: number;
}

export interface Belief { text: string; strength: number; week: number }
export interface DurableFact { text: string; week: number; from?: string }

export interface PersonMemory {
  episodic: EpisodicMemory[];
  beliefs: Belief[];
  facts: DurableFact[];
  /** Gist: what a decayed memory leaves behind. */
  gist: string[];
  /** The shape of her time here, in a few sentences of her own, written when the bank was last
   *  condensed (engine/condense). */
  digest?: string;
  condensed_week?: number;
}

/** A directed relationship. Warmth is liking; attraction is wanting; they are not the same
 *  number and conflating them is why so many sims have everyone falling in love with whoever
 *  was nice to them. */
export interface Edge {
  from: string;
  to: string;
  warmth: number;      // −100 … +100
  trust: number;       // −100 … +100
  attraction: number;  // 0 … 100
  power: number;       // −100 (owned by) … +100 (owns)
  roles: string[];     // "sister", "rival", "lover", "mother", "her Head Girl"
  note?: string;
  weeks_known: number;
}

export interface Rumor {
  id: string;
  content: string;
  /** Local gossip from a walk: which place. It's only talked about there. */
  where?: string;
  truth: "true" | "distorted" | "false";
  salience: number;
  charge: -1 | 0 | 1;
  knowers: string[];
  about?: string;
  week: number;
}

/* ────────────────────────────────────────────────────────────────────────────────────────────
 * PART 3 — THE ARCOLOGY
 * ──────────────────────────────────────────────────────────────────────────────────────────── */

/** Doctrine ids. The old game had thirty-three of these as loose globals with parallel arrays for
 *  research, decoration, law and SMR. Here a doctrine is one record in data/doctrines.ts and this
 *  is only its key. */
export type DoctrineId = string;

export interface DoctrineState {
  /** 0–100 adoption. Past 90 the doctrine is culturally established and starts paying. */
  adoption: number;
  /** Decoration level 0–5 — what the arcology LOOKS like under this doctrine. */
  decoration: number;
  /** Whether the doctrine's research has been bought. */
  research: boolean;
  /** Per-doctrine policy switches, keyed by the policy id in the doctrine's own record. */
  policies: Record<string, number>;
  adopted_week: number;
}

export interface Sector {
  id: string;
  kind: "residential" | "commercial" | "industrial" | "manufacturing" | "civic";
  /** Owned by the player, a citizen, or nobody. */
  owner: "you" | "citizen" | "vacant";
  /** 0–100 how well it is doing — feeds prosperity and rent. */
  condition: number;
}

export interface Facility {
  id: string;
  kind: string;                 // key into data/facilities.ts
  name: string;
  level: number;                // 0 = not built
  upgrades: Record<string, number>;
  capacity: number;
  manager?: string;             // person id
  workers: string[];            // person id list; authoritative, `Person.facility` mirrors it
  decoration: number;
  /** Per-facility switches (the old game's dozens of booleans, one bag). */
  settings: Record<string, number | boolean | string>;
}

export interface Neighbour {
  id: string;
  name: string;
  direction: string;
  prosperity: number;
  ownership: number;            // how much of it you hold
  attitude: number;             // −100 hostile … +100 aligned
  doctrines: DoctrineId[];
  /** What they are doing to you, and how far along it is. */
  scheme?: { kind: "embargo" | "influence" | "cyber" | "raid"; progress: number; target?: string };
}

export interface Loan {
  lender: "bank" | "shark";
  principal: number;
  apr: number;
  due_week: number;
  installments: number;
}

/** A project the arcology is running: construction, research, a doctrine push, a war. Replaces
 *  the old game's scattered `V.xxxUpgrade` integers with something the UI can render as a list of
 *  things in progress and the narrator can mention. */
export interface Project {
  id: string;
  title: string;
  kind: "construction" | "research" | "doctrine" | "security" | "trade";
  weeks_left: number;
  weekly_cost: number;
  on_complete: { effect: string; payload?: Record<string, unknown> };
}

export interface Arcology {
  name: string;
  /** Where in the world it sits — flavour, and the source of the local labour market. */
  region: string;
  week: number;
  /** −∞ … cash on hand. Going negative is survivable for a while; see economy.ts. */
  cash: number;
  /** Reputation, 0–20000 in the old game's scale, kept because its curves are tuned. */
  rep: number;
  prosperity: number;           // 0–200
  security: number;             // 0–100
  crime: number;                // 0–100
  /** Citizen population, which the doctrines and the economy both move. */
  population: number;
  /** How much of the arcology you own outright, 0–100. */
  ownership: number;
  sectors: Sector[];
  facilities: Record<string, Facility>;
  doctrines: Record<DoctrineId, DoctrineState>;
  /** Arcology-wide laws and policies keyed by id in data/policies.ts. */
  policies: Record<string, number>;
  neighbours: Neighbour[];
  loans: Loan[];
  projects: Project[];
  /** The mercenary company, if you have one. */
  mercenaries: { hired: boolean; strength: number; loyalty: number; upkeep: number };
  /** Walls, drone racks, armory: 0–3 each. See engine/battles. */
  defenses?: Record<import("./battles").Defense, number>;
  /** Food, which the farmyard and the population both touch. Running out is a real failure state. */
  food: { stores: number; production: number; consumption: number };
  /** The city's opinion of you as a crowd, distinct from any individual's. −10 … +10. */
  public_standing: number;
}

/* ────────────────────────────────────────────────────────────────────────────────────────────
 * PART 4 — THE WEEK, THE SCENE, AND THE SAVE
 * ──────────────────────────────────────────────────────────────────────────────────────────── */

export interface LedgerEntry {
  category: string;
  label: string;
  cash: number;
  rep: number;
  /** The person this line is about, when it is about a person. Makes the per-slave view free. */
  person?: string;
}

/** One line of the week report. `weight` orders them; `tone` colours them. */
export interface ReportLine {
  person?: string;
  facility?: string;
  text: string;
  tone: "good" | "bad" | "neutral" | "warning";
  weight: number;
}

export interface WeekReport {
  week: number;
  ledger: LedgerEntry[];
  lines: ReportLine[];
  cash_start: number;
  cash_end: number;
  rep_start: number;
  rep_end: number;
  /** Anything the week could not do and wants the player to know about. */
  problems: string[];
  /** Written by the narrator when a model is configured — a paragraph over the top of the
   *  numbers. Absent is fine; the numbers are the record. */
  prose?: string;
  /** The city this week: scenes from ordinary life (engine/citylife). */
  city?: import("./citylife").Scene[];
  /** The narrator's column on the week, written only when asked. */
  city_prose?: { model: string; text: string };
}

export type ActionMode = "do" | "say" | "think" | "story";

export interface TurnEntry {
  turn: number;
  week: number;
  action: string;
  mode: ActionMode;
  prose: string;
  summary: string;
  present: string[];
  location: string;
  time: string;
  /** What the bookkeeper actually recorded, kept so a thin turn is visible rather than silent. */
  bookkeeping: "ok" | "thin" | "failed" | "offline";
  tokens_in?: number;
  tokens_out?: number;
  cost?: number;
  /** The picture of this moment, when a local sampler painted one. Stored inline as a shrunk JPEG;
   *  see lib/diffusion.ts for why that matters to a long campaign. */
  image?: string;
}

export interface SceneState {
  pace?: import("./conversation").Pace;
  privateAim?: {key:string; text:string};
  location: string;
  time: string;                // "Week 12, Tuesday 14:30"
  present: string[];
  present_prev: string[];
  weather: string;
  /** People the engine walked into or out of the scene this turn — the narrator has to be told,
   *  or it writes around a hole where a person was. */
  arrivals_pending: string[];
  departures_pending: { name: string; to: string; why: string }[];
}

export interface ModelSettings {
  narrator_model: string;
  bookkeeper_model: string;
  forge_model: string;
  fallback_model: string;
  fallback_chosen?: boolean;
  image_model: string;
  /** An OpenRouter model that outputs images, for the photographic redraws. */
  photo_model?: string;
  context_memories_k: number;
  history_window: number;
  lean_mode: boolean;
  /** Have the model write out what happens after you answer an event. Off: the game's own line and
   *  what changed, and you can still ask for it played out. Default on. */
  write_outcomes?: boolean;
  token_budget: number;
  /** 0–10: how much the world throws at you unprompted. 0 = it only ever answers what you do. */
  tension: number;
  /** Repair the narrator's tics in place (see engine/reviser.ts). Off by default. */
  prose_reviser: boolean;
  /** Condense a big memory bank with one quick model call when it gets large (engine/condense).
   *  Default on. */
  auto_condense?: boolean;
  /** The cheap model that writes the city feed in the background. Empty uses the bookkeeper. */
  feed_model?: string;
  /** Minutes between feed batches while the game is open. 0 turns the background feed off. */
  feed_pace?: number;
}

/** A standing order. The old game's Rules Assistant, rebuilt as data: a list of conditions and a
 *  list of effects, both from closed vocabularies, so the whole rule can be rendered as a
 *  sentence, dry-run before it fires, and explained afterwards in the report. */
export interface StandingOrder {
  id: string;
  name: string;
  enabled: boolean;
  /** Lower runs first; ties break on id. A person is touched by every matching rule in order. */
  priority: number;
  conditions: RuleCondition[];
  effects: RuleEffect[];
  /** Set by the last dry run: who this would touch right now. */
  preview?: string[];
}

export interface RuleCondition {
  field: string;      // key into RULE_FIELDS (engine/rules.ts)
  op: "lt" | "lte" | "gt" | "gte" | "eq" | "neq" | "in" | "nin" | "has" | "hasnot";
  value: string | number | string[];
}

export interface RuleEffect {
  field: string;      // key into RULE_EFFECTS
  value: string | number | boolean;
}

export interface Notification {
  id: string;
  week: number;
  text: string;
  kind: "info" | "warning" | "danger" | "good";
  person?: string;
  seen: boolean;
}

/** A pending event: chosen deterministically at week's end, played as a scene. */
export interface PendingEvent {
  proposal?: import("./pursuits").Proposal;
  id: string;
  kind: string;                 // key into data/events.ts
  person?: string;
  facility?: string;
  /** A second person the event is about, when it's between two of them. */
  other?: string;
  /** The situation, in one sentence, handed to the narrator as the seed of the scene. */
  seed: string;
  /** What the player can do about it without opening a scene — always at least one exit. */
  options: { id: string; label: string; note?: string }[];
  week: number;
  severity: "minor" | "notable" | "major";
  /** Set once a model has written this event over the engine's version. See engine/living. */
  written?: { model: string; title?: string };
  /** Options a model added from the closed effect table, resolved by engine/dynamic. */
  extra?: { id: string; label: string; note?: string }[];
  /** What a generated event leaves open for a later one to pick up. See engine/chronicle. */
  hook?: string;
  /** Why it's happening now, when the world brought it (engine/region). */
  cause?: string;
  /** A concrete request the engine found for her, which "grant"/"refuse" choices act on. See engine/wants. */
  ask?: import("./asks").Ask;
  /** Which way each choice leans on where the world is going: 1 feeds it, −1 fights it. See engine/direction. */
  leans?: Record<string, number>;
}

export interface SaveState {
  /** The city as somewhere: where you are, what's happened, who it happened to. See engine/town. */
  /** How afraid the city is of the owner, and of what (engine/dread). */
  dread?: import("./dread").Dread;
  /** The history everyone shares, rolled once (engine/history). */
  lore?: import("./history").Lore;
  town?: import("./town/types").TownState;
  /** The one direction the narrator steers the world toward, and how far it has got. See engine/direction. */
  direction?: import("./direction").WorldDirection;
  /** What your slaves may do with each other and themselves. See engine/houserules. */
  slave_rules?: import("./houserules").SlaveRules;
  /** Whether free citizens may come to the owner with offers, complaints and petitions. Closed unless he opens it. */
  citizen_access?: "closed" | "open";
  /** Whether citizens may own slaves of their own. Only the owner's slaves exist unless he allows it. */
  citizen_slaves?: "no" | "yes";
  /** What has already happened, so the next thing can grow out of it. See engine/chronicle. */
  chronicle?: import("./chronicle").ChronicleEntry[];
  /** Rulers of the other powers, and what you've said to each other. See engine/diplomacy. */
  diplomacy?: import("./diplomacy").DiplomacyState;
  /** Arcologies your women run for you. See engine/governor. */
  governors?: import("./governor").Governorship[];
  /** When each kind of event last fired, keyed by kind or kind:person. Stops repeats. */
  event_log?: Record<string, number>;
  /** Answered events on the Penthouse, kept in the save until you close them, so leaving the page
   *  or reloading doesn't lose what came of them (views/Penthouse). */
  /** Storylines and people the player ended for good (engine/bans). */
  bans?: { id: string; week: number; words: string[]; faces: string[]; what: string }[];
  outcomes?: { id: string; setup?: string; chose: string; text: string; person?: string; others?: string[]; moment?: string; facts?: string; auto?: boolean; chips?: { text: string; good: boolean }[]; own?: boolean; deed?: string }[];
  /** What the last goings-on were about, so the next ones aren't the same thread again (engine/goings). */
  goings_seen?: { week: number; person: string; key: string; title?: string; who: string[]; topic?: string }[];
  id: string;
  name: string;
  schema: number;
  created_at: string;
  updated_at: string;
  models: ModelSettings;
  arcology: Arcology;
  people: Record<string, Person>;
  memory: Record<string, PersonMemory>;
  edges: Edge[];
  rumors: Rumor[];
  /** The player character. Owns a body and a psyche like anyone else — the engine simply never
   *  authors their interior (see KERNEL.md, "never the player"). */
  player: Player;
  scene: SceneState;
  turn: number;
  history: TurnEntry[];
  reports: WeekReport[];
  orders: StandingOrder[];
  events: PendingEvent[];
  /** What the household is asking you for this week. See engine/asks.ts. */
  asks?: import("./asks").Ask[];
  /** Scenes that grew out of a reaction, open until you close them. See engine/moments. */
  moments?: import("./moments").Moment[];
  /** Hero slaves who have already turned up this game. */
  heroes_seen?: string[];
  /** Every attack on the arcology, newest last. See engine/battles. */
  battles?: import("./battles").Battle[];
  /** The receivers and the schedule. See engine/fctv. */
  fctv?: import("./fctv").FCTV;
  /** Your slave corporation. See engine/corp. */
  corp?: import("./corp").Corp;
  /** The arcology's AI. See engine/assistant. */
  assistant?: import("./assistant").Assistant;
  /** What ended scenes left behind. See engine/deeds. */
  deeds?: import("./deeds").Deed[];
  /** Standing orders you gave the whole household. See engine/agreements. */
  house_rules?: import("./agreements").Agreement[];
  /** When a slave holds your collar: how she rules. See engine/reign. */
  reign?: import("./reign").Reign;
  /** Laws you wrote yourself. See data/customlaws. */
  custom_laws?: import("../data/customlaws").CustomLaw[];
  /** Photographs of a typical household in each society on the Compare screen, by society id. */
  compare_photos?: Record<string, { model: string; week: number; url?: string; error?: string; fp?: string }>;
  /** The narrator's telling of a household's day, by "society:other". */
  compare_stories?: Record<string, { model: string; week: number; text: string; fp?: string }>;
  /** The narrator's outfits for each society's household, while its laws and habits still match `fp`. */
  compare_written?: Record<string, { model: string; week: number; fp: string; outfits: import("./compare").Outfits }>;
  /** Campaigns you are paying for, and the last week you spoke. See engine/civic. */
  campaigns?: import("./civic").Campaign[];
  /** Who lives in the city, by class, what they're taxed, and the border. See engine/citizens. */
  citizens?: import("./citizens").Citizens;
  /** The threats your own state has grown, and the watch. See engine/fronts. */
  fronts?: import("./fronts").FrontsState;
  /** How the player writes, and the narration they rewrote. See engine/yourvoice. */
  yourvoice?: import("./yourvoice").YourVoice;
  last_speech?: number;
  /** What the city has come to think is normal. See engine/culture. */
  culture?: import("./culture").Culture;
  /** Laws the court has passed, and the cases before it. See engine/court. */
  laws?: import("./court").LawInForce[];
  court?: import("./court").CourtState;
  /** Twists, ambitions and the end of the run. See engine/run.ts. */
  run?: import("./run").RunState;
  /** Your origin, your cast, and the arcs this run has drawn. See engine/story.ts. */
  story?: import("./story").StoryState;
  /** The Supplicationism plot chain — see engine/reversal.ts. */
  reversal?: import("./reversal").ReversalState;
  /** One of your women, given to another man while you watch. See engine/cuckold.ts. */
  cuckold?: import("./cuckold").CuckState;
  notifications: Notification[];
  /** Market state — who is for sale this week, and at what. Regenerated weekly. */
  market: MarketState;
  /** Standing retcons: the player's veto over anything the narrator invented. */
  retcons: { text: string; week: number; kind: "veto" | "correction" }[];
  /** World-scale facts, always in context. */
  canon: string[];
  /** THE THREADS — the situations the simulation has noticed about itself. See engine/threads.ts. */
  threads?: import("./threads").Thread[];
  /** Twelve weeks of six scalars per person, so a detector can see a trend rather than a value. */
  traces?: Record<string, import("./trace").Trace>;
  /** THE CITY — districts, trade routes, and the whole expand/exploit half of the game.
   *  Absent on saves written before it existed; engine/city.ts builds one on demand. */
  city?: import("./city").CityState;
  /** THE WORLD — weather, climate, the economy and the Old World regions. Built on demand. */
  world?: import("./world").WorldState;
  /** Your arsenal, the other powers, and your wars. See engine/power and engine/war. */
  empire?: import("./power").Empire;
  /** The world screen: research, involvement in wars, visits abroad. */
  globe?: import("./globe").Globe;
  /** Public works you have built, by id: how many levels of each. */
  works?: { levels: Record<string, number> };
  /** Gene programs run on the slaves and the citizens. See engine/genome. */
  genome?: import("./genome").Genome;
  /** Menial slaves you own in bulk, and the ones your citizens own. See engine/menials. */
  menials?: import("./menials").Menials;
  /** Faces of people who aren't yours but keep turning up. See engine/faces.ts. */
  faces?: Record<string, import("./faces").Face>;
  /** The other powers' own lives: their ties, their news, and what might bring them to you. */
  region?: import("./region").RegionMind;
  /** How much the other powers bother you: envoys, offers, summits. Default "some". */
  world_pace?: "none" | "some" | "full";
  /** Business, money, diplomacy and city paperwork as events: off (the default), one a month, or all
   *  of it. See engine/events isBusiness. */
  business_events?: "off" | "some" | "on";
  /** Long stories grown from this arcology. See engine/saga.ts. */
  sagas?: import("./saga").SagaState;
  /** The city's message boards, written in the background (engine/feed.ts). */
  feed?: import("./feed").FeedState;
  /** Scenes of city life shown recently, by key, so the week report doesn't repeat itself. */
  citylife_seen?: Record<string, number>;
  /** The content switches, which the original carried as V.seeExtreme, V.seeCircumcision and the
   *  rest. Defaulted on — this is the game it is — but the surgery table and a handful of acts
   *  read them, because the original let you turn the ugliest parts off and so does this. */
  content?: { extreme?: boolean; circumcision?: boolean; watersports?: boolean; hyper?: boolean };
  /** Everything the integrity checks caught, counted rather than forgotten. */
  integrity: { fires: { week: number; kind: string; detail: string }[] };
  /** Rollback ring, newest last, max 8. */
  snapshots: { turn: number; week: number; blob: string }[];
  telemetry: { turn: number; ms: number; tokens_in: number; tokens_out: number; cost: number; ts: number }[];
  /** The last thing the tic detector, the maxim detector and friends caught, quoted back at the
   *  narrator next turn. Weft's single most effective correction channel. */
  corrections: { leak?: string; filler?: string; maxim?: string; echo?: string; reprint?: string; stock?: string; contrast?: string };
}

export interface Player {
  name: string;
  pronouns: Pronouns;
  /** Chosen, or settled once from the body and address for a save from before there was a choice. */
  pronouns_set?: boolean;
  age: number;
  title: string;
  /** What the household calls you to your face: "Master", "Mistress", "Sir", a name. */
  address?: string;
  /** The player's own body, in the same shape as anyone's — the old game modelled this and it
   *  matters for scenes. */
  body: Partial<Body> & { appearance_facts: string };
  /** What you wear, from the same wardrobe as everyone. */
  clothes?: string;
  shoes?: string;
  legwear?: string;
  look?: Look;
  /** Career before the arcology; sets starting skills and how citizens read you. */
  career: string;
  skills: Record<string, number>;
  /** Skills the player made up for themselves; their numbers live in `skills` under the same id. See engine/player. */
  custom_skills?: import("./player").CustomSkill[];
  /** What the owner is doing this week, and did last week. See engine/yourweek. */
  plan?: import("./yourweek").WeekPlan;
  last_plan?: import("./yourweek").WeekPlan;
  /** This week's three suggestions, so they aren't asked for again every time the screen opens. */
  plan_options?: { week: number; options: import("./yourweek").PlanOption[] };
  /** What surgery has done to the owner's body, so the city can tell a bought size from a born one. */
  surgery?: { dick_from?: number; dick_week?: number };
  /** How the world reads a small household: the owner who keeps only one or two. See engine/fewslaves. */
  few?: import("./fewslaves").FewState;
  /** A marriage the owner wrote the terms of themselves. See engine/marriage. */
  marriage?: import("./marriage").Marriage;
  /** How the player describes themselves, for the narrator. Wins over what's read from the record. See engine/self. */
  self?: string;
  /** A course of study you paid for, while it runs. See engine/player. */
  training?: { skill: string; tier: import("./player").Tier; left: number; gain: number };
  /** Reputation with your own household, as opposed to the city: what your slaves believe about
   *  how you treat people, aggregated. Derived, cached here. */
  household_read: { feared: number; trusted: number; label: string };
  /** The self-report the engine is not allowed to overrule: how tightly the player is holding
   *  themselves. Caps their relaxation, never lifts it. */
  tightness?: number;
  /** SET WHEN SOMEBODY ELSE IS RUNNING THIS. The person id of whoever holds the arcology and, on
   *  the registry, holds you. See engine/romance.ts — this is the far end of the ladder, and it is
   *  a playable state rather than a game over. */
  owned_by?: string;
  /** What's on your body right now, and the last thing it did (engine/marks). */
  stains?: import("./marks").Mark[];
  beat?: { kind: import("./marks").BeatKind; n: number };
  /** Set when you kneel: whether you asked to keep a hand in running things (engine/share). */
  ask_hand?: boolean;
  /** What you have left in the tank, 0–100. Spent on the interaction loop, back by the week: a
   *  body that has been at it all week is not a body that wants a fifth thing. */
  need?: number;
}

export interface MarketState {
  week: number;
  /** Slaves currently on offer, by market id. Generated fresh each week. */
  offers: Record<string, MarketOffer[]>;
  /** The recruiter's standing target, if a slave is assigned to recruiting. */
  recruiting?: string;
  /** Custom orders in flight: you paid for a body to spec and it is being found. */
  orders: { id: string; spec: Record<string, string | number>; weeks_left: number; price: number }[];
}

export interface MarketOffer {
  id: string;
  market: string;
  /** The person, already generated — buying is a transfer, not a roll. */
  person: Person;
  price: number;
  /** What the seller says, which is not always true. */
  pitch: string;
  /** Facts the seller is hiding, revealed by inspection or by owning them a while. */
  hidden: string[];
}

export const SCHEMA_VERSION = 1;

export const DEFAULT_MODELS: ModelSettings = {
  narrator_model: "deepseek/deepseek-chat",
  bookkeeper_model: "deepseek/deepseek-chat",
  forge_model: "deepseek/deepseek-chat",
  fallback_model: "",
  image_model: "",
  context_memories_k: 4,
  history_window: 6,
  lean_mode: false,
  token_budget: 0,
  tension: 5,
  prose_reviser: false,
};
