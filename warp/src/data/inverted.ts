/**
 * WHICH WAY IT POINTS.
 *
 * A fetish is something she does to other people, the owner included, whatever their body: foot
 * worship is her wanting her feet worshipped, sissification is her wanting to sissify someone. When
 * it points the other way, at her, the name says so in brackets: "foot worship (inverted)" is her
 * wanting to worship feet, "sissification (inverted)" is her wanting to be made the sissy.
 *
 * The ones that were always about being done to (submissive, masochist, spanking) are named as the
 * inverted form of their giving twin where there is one, so "sadist (inverted)" is a masochist.
 * The giving ones without a twin can be rolled inverted, and this file is what each one is then.
 */

/** Display names for the fetishes that were always about being done to. */
export const RECEIVING_LABEL: Record<string, string> = {
  submissive: "dom (inverted)",
  masochist: "sadist (inverted)",
  bondage: "rigger (inverted)",
  spanking: "disciplinarian (inverted)",
  chastity: "keyholder (inverted)",
  denial: "orgasm denial (inverted)",
  degradation: "degradation (inverted)",
  petplay: "petplay (inverted)",
  ravishment: "ravishment (inverted)",
  praise: "praise (inverted)",
  freeuse: "free use (inverted)",
  humiliation: "humiliation (inverted)",
  tickling: "tickling (inverted)",
  wax: "wax (inverted)",
  knifeplay: "knifeplay (inverted)",
  gangbang: "gangbang (inverted)",
};

export interface Inversion {
  /** The fetish line: what she wants. */
  note: string;
  /** In bed. */
  shows: string;
  /** Who she is because of it, all day. */
  is: string;
  /** Aimed at the owner, directly, as "like …" would finish. */
  aim: string;
  /** Aimed at the owner, wordlessly and deniably. */
  hint: string;
  /** What she buys the owner. */
  gift: string;
}

/** The giving fetishes that can point at her instead. */
export const INVERTED: Record<string, Inversion> = {
  footworship: {
    note: "She wants to worship feet: kneel, rub them, kiss them, suck the toes one at a time and lick the soles.",
    shows: "she wants to be at someone's feet. She kneels, takes a foot in both hands, kisses it, sucks the toes and licks the sole, and being pushed away with one does as much for her as anything",
    is: "She's always aware of other people's feet. She sits low, notices shoes, and offers to rub tired feet before anyone's asked.",
    aim: "kneeling to take your shoes off and putting her mouth to your feet",
    hint: "sitting on the floor near your feet, offering to take your shoes off when you come in, her hands lingering on your ankles",
    gift: "a basin, oils and a soft towel, for your feet, and her",
  },
  armpits: {
    note: "She wants to bury her face in someone's armpit, smell it and lick it clean.",
    shows: "she wants her face in an armpit. She noses into it, breathes deep and licks, and the smell of someone is what gets her there",
    is: "She's drawn to how people smell. She stands close, leans into necks and shoulders, and breathes in when she thinks nobody notices.",
    aim: "pushing her face into your armpit and breathing you in",
    hint: "standing close enough to smell you, leaning in when you lift your arm, her nose near your shoulder",
    gift: "nothing but a request that you don't shower tonight, left on a note",
  },
  musk: {
    note: "She wants to be pressed into someone's smell after they've sweated through a day.",
    shows: "she wants someone's smell. Unwashed, sweaty, a day's worth, and her face pressed into it, and she breathes it in until she's dizzy",
    is: "She notices smells, and she likes the strong ones. She picks up worn clothes and holds them a second too long.",
    aim: "pressing her face to you after a long day and breathing you in",
    hint: "picking up your worn shirt and holding it to her face a moment too long, lingering close when you come in sweaty",
    gift: "a request, folded small, that you keep your shirt on for her tonight",
  },
  facesitting: {
    note: "She wants to be sat on: a weight on her face, thighs around her ears, breathing when she's allowed.",
    shows: "she wants to be under someone. Lying back, sat on, a weight on her face and thighs closed around her head, breathing when she's let to",
    is: "She likes being low. She sits on floors, lies down near people, and looks up at whoever's standing.",
    aim: "lying back on the bed and pulling you up by the hips towards her face",
    hint: "lying on the rug at your feet, looking up at you, and staying there",
    gift: "a cushion for her head, put down at the foot of your bed",
  },
  assworship: {
    note: "She wants to worship an ass: kiss it, lick it, her face where she's told.",
    shows: "she wants her face in someone's ass. She kisses it, spreads it, licks where she's told and stays there",
    is: "She looks at people's asses and doesn't hide it well. She walks behind people on purpose.",
    aim: "kneeling behind you and putting her mouth on your ass",
    hint: "walking behind you, her eyes low, her hand settling on your hip when you pass close",
    gift: "massage oil, with a note that says where she means it to go",
  },
  goddess: {
    note: "She wants someone to worship: to kneel to them, praise them, serve them and treat their body as holy.",
    shows: "she wants to worship. On her knees, kissing every part of someone, praising them out loud, and being let near is what does it",
    is: "She looks up to people too much. She serves, praises, and makes much of whoever she's decided is above her.",
    aim: "kneeling to you, kissing your hands and telling you what you are to her",
    hint: "serving you first, standing when you come in, her eyes on you a little too long and too bright",
    gift: "a little shrine of things that are yours, set up in her room",
  },
  boots: {
    note: "She wants to worship boots: lick the leather clean, sole and heel, and kiss them.",
    shows: "she wants a boot to worship. On the floor, licking leather clean, kissing the toe, and being stepped on after",
    is: "She notices people's shoes and polishes them without being asked.",
    aim: "kneeling at your boots and putting her tongue to the leather",
    hint: "polishing your shoes without being asked, kneeling to do your laces, lingering there",
    gift: "a tin of polish and a brush, and her, on her knees, to use them",
  },
  trampling: {
    note: "She wants to be stood on, with someone's whole weight on her chest, her stomach, her face.",
    shows: "she wants to be stood on. Flat on the floor, someone's weight on her, a heel grinding in, and taking it",
    is: "She lies on floors and doesn't move out of the way of feet.",
    aim: "lying down in front of you and pulling your foot onto her",
    hint: "lying on the floor where you'll walk, not moving when your foot comes close",
    gift: "a soft mat by your bed, for her to lie on",
  },
  furniture: {
    note: "She wants to be used as furniture: a footstool, a seat, a table, and forgotten.",
    shows: "she wants to be a thing. Under someone's feet, holding their drink, still and silent, used and forgotten",
    is: "She makes herself useful in still ways: holding things, waiting, staying put for hours.",
    aim: "getting on her hands and knees by your chair so you'll put your feet on her",
    hint: "kneeling by your chair at just the height of a footstool, and staying very still",
    gift: "a little tray she can balance on her back, for your drink",
  },
  sissy: {
    note: "She wants to be sissified: put in frills, panties and makeup, made a giggly girly doll and made to act it.",
    shows: "she wants to be made a sissy. Frilly panties, pigtails, too much makeup, a babyish name, and made to giggle and curtsey and act it while she's used",
    is: "She dresses girlier than she needs to: bows, frills, pink, and she acts it.",
    aim: "turning up in frills and pigtails and curtseying to you",
    hint: "a bow in her hair, frillier things than she used to wear, a little curtsey when she thinks you're looking",
    gift: "a frilly dress and a pair of ribbons, held up to herself, waiting for you to say she can wear them",
  },
  cei: {
    note: "She wants to be made to eat her own come, off someone's fingers or off herself.",
    shows: "she wants to be made to clean up her own mess with her tongue, off a hand, a thigh or a floor, and to be watched doing it",
    is: "She's tidy about her own mess, and cleans up after herself with her mouth when she thinks nobody's looking.",
    aim: "taking your fingers after you've touched her and licking them clean",
    hint: "licking her own fingers clean after, holding your eyes while she does",
    gift: "a request, whispered, that you make her clean up after herself",
  },
  spit: {
    note: "She wants to be spat on: in her open mouth, on her face, and to take it.",
    shows: "she wants to be spat on. Mouth open, face up, and she swallows it",
    is: "She's not squeamish about anything that comes out of someone else's mouth.",
    aim: "tipping her face up to you with her mouth open",
    hint: "finishing your drink when you leave it, her face tipped up close to yours when you talk",
    gift: "her open mouth, and nothing else",
  },
  sph: {
    note: "She wants to be laughed at and found wanting: her body measured, compared and judged small.",
    shows: "she wants to be judged and found wanting. Measured, compared, laughed at, told she's not enough, and it makes her wetter than praise",
    is: "She's quick to run herself down and lights up oddly when someone agrees.",
    aim: "undressing in front of you and waiting for you to tell her what's wrong with her",
    hint: "pointing out her own flaws in front of you, and watching to see if you agree",
    gift: "a tape measure, left beside her on the bed",
  },
  ballbusting: {
    note: "She wants to be hurt between the legs: a knee, a slap, a squeeze, and the shock of it.",
    shows: "she wants to be hit between the legs. A slap or a knee or a squeeze, and the shock of it is what gets her off",
    is: "She's careless about where she gets knocked, and doesn't protect herself where most people would.",
    aim: "standing with her legs apart in front of you and waiting",
    hint: "standing open-legged in front of you, flinching and then not moving when your hand comes near",
    gift: "a request, very quiet, that you slap her there",
  },
  findom: {
    note: "She wants to pay. Handing over money, gifts and everything she has because someone said so is what gets her wet.",
    shows: "she wants to give her money away. Handing it over because she's told to, emptying her purse, being made to pay for the privilege, is what gets her off",
    is: "She gives things away. She pays for others, offers what she has, and is oddly happy with an empty purse.",
    aim: "emptying her purse into your hand and asking you to take more",
    hint: "leaving money where you'll find it, paying for things of yours before you can, her purse held open near you",
    gift: "an envelope with most of her purse in it",
  },
  cuckoldress: {
    note: "She wants to watch the one she loves with someone better than her, and be told she isn't enough.",
    shows: "she wants to watch her partner with someone else, someone better than her, and be told about it, and be made to help",
    is: "She points out who else her partner might like, and watches what happens.",
    aim: "bringing another woman to you and watching",
    hint: "pointing out who's looking at you, sending another girl in with your drink, and watching from the door",
    gift: "another woman, sent to your room, and her in the corner",
  },
  pegging: {
    note: "She wants to be taken with a strap-on, by someone who isn't supposed to be the one doing it.",
    shows: "she wants a strap-on used on her. Bent over, held down and taken with it, and who's wearing it matters",
    is: "She talks about turning the tables, and always in the direction of her being the one turned.",
    aim: "putting a strap-on in your hands and bending over",
    hint: "leaving a harness where you'll find it, and asking nothing",
    gift: "a strap-on and a harness in your size, and her, bent over the bed",
  },
  mommydom: {
    note: "She wants to be mothered: fed, told she's a good girl, put to bed, and taken care of like a baby.",
    shows: "she wants to be babied. Nursed, told she's a good girl, held and fed and fucked slow, and she goes soft and small for it",
    is: "She gets small around people who look after her, curls up, and asks to be tucked in.",
    aim: "curling up against you with her head on your chest and asking to be held",
    hint: "falling asleep against you, asking for her food cut up, a small voice when she's tired",
    gift: "a soft blanket, for you to tuck her in with",
  },
};

export const canInvert = (id: string): boolean => id in INVERTED;
