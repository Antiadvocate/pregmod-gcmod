/**
 * ARCS THAT READ WHAT YOU DID — story that starts because of a scene you ended.
 *
 * "Talk of the arcology" starts when something you did in public gets around. "The Collar" starts
 * when you gave yourself to one of your slaves, whether anyone saw or not. Both read the deed log
 * (engine/deeds.ts) and quote it, so the scene you played is what they're about.
 */
import type { ArcDef, Ctx } from "../../engine/story";
import { ownedAdults } from "../../engine/story";
import { deedsOf, type Deed } from "../../engine/deeds";
import { romanceOf, shiftDominion } from "../../engine/romance";
import { reversalOf } from "../../engine/reversal";
import { read } from "../../engine/obedience";
import { clamp } from "../../engine/psyche";

const latestPublic = (s: import("../../engine/types").SaveState): Deed | undefined =>
  [...deedsOf(s)].reverse().find((d) => d.public && s.arcology.week - d.week <= 3 && d.id !== s.story?.flags["talk_deed"]);
const deedOf = (c: Ctx): Deed | undefined => deedsOf(c.s).find((d) => d.id === c.flag("talk_deed"));
const quote = (d?: Deed) => (d ? d.summary.replace(/^You /, "the owner ").replace(/\.$/, "") : "what you did");
const kind = (d?: Deed) => {
  const t = d?.tags ?? [];
  if (t.includes("owner_enslaved") || t.includes("owner_submitted")) return "submission";
  if (t.some((x) => ["cruelty", "humiliated_her", "punished", "threatened_sale"].includes(x))) return "cruelty";
  if (t.some((x) => ["freed_her", "married_her", "mercy", "gift", "tenderness", "feet_worship"].includes(x))) return "kindness";
  return "other";
};
const doc = (c: Ctx, id: string, n: number) => { const st = c.s.arcology.doctrines[id]; if (st) { st.adoption = clamp(st.adoption + n, 0, 100); c.out.push(`${id.replace(/_/g, " ")} ${n > 0 ? "gains" : "loses"} ground`); } };

const talk: ArcDef = {
  id: "w_talk", title: "Talk of the Arcology", kind: "world", repeat: 6,
  when: (s) => !!latestPublic(s),
  subject: (s) => { const d = latestPublic(s); if (s.story && d) s.story.flags["talk_deed"] = d.id; return d?.person ? s.people[d.person] : undefined; },
  start: "talk",
  beats: {
    talk: {
      title: "Everyone's talking about it",
      text: (c) => {
        const d = deedOf(c);
        const k = kind(d);
        return `It's all over ${c.arcology}: ${quote(d)}. People are repeating it in the bars on the promenade, and a version of it with a lot of details added has already reached the arcology across the strait.

${k === "submission" ? `The reaction is split down the middle. Some citizens think it's the most shocking thing an owner has ever done in the Free Cities. Others are fascinated, and a few have started asking their own slaves questions they've never asked before. The Owners' Association has sent a short, cold note asking whether the rumors are true.`
  : k === "cruelty" ? `Plenty of citizens approve, because it's what slaves are for, and they like an owner who shows it. But ${c.sn === "she" ? "the slave" : c.sn} is well known on the promenade, and some people who used to smile at her now look at you differently.`
  : k === "kindness" ? `Most citizens think it's touching. Some of the harder ones think you've gone soft, and say so in the bars, and one of them wants to know if you'll be freeing the whole household next.`
  : `Nobody agrees on what it means, but everyone has an opinion.`}

${c.subj ? `${c.sn} has heard what people are saying, and she's watching to see what you do about it.` : ""}`;
      },
      options: [
        { id: "own", label: "Own it, publicly",
          run: (c) => {
            const d = deedOf(c); const k = kind(d);
            if (k === "submission") { const rev = reversalOf(c.s); rev.deference = clamp(rev.deference + 10, 0, 100); rev.association = clamp(rev.association - 10, -100, 100); c.rep(-300); doc(c, "supplication", 8); if (c.subj) shiftDominion(c.s, c.subj, 10, "you told the whole arcology it was true"); c.treat(c.subj, "recognition", 6, "you told the arcology it was true");
              return { text: `You go on the arcology feed and say it plainly, that yes, it happened, and you meant every bit of it, and you watch the comment counters spin while you're still talking. ${c.subj ? `${c.sn} watches it on the screen in the slave quarters with the others crowded round her, and she sits there for a long time afterwards without a word, turning it over in her head.` : ""} The Association doesn't bother sending another note, because after a broadcast like that there isn't much left for a note to ask.`, end: "you owned it in public" }; }
            if (k === "cruelty") { c.rep(300); doc(c, "degradationist", 6); doc(c, "paternalist", -6); c.household("coercion", 2, "the owner boasted about it in public"); return { text: `You tell anyone who asks that she got exactly what she deserved and that the rest of them will get the same if they earn it, and the harder citizens cheer you for it in the bars, because it's the sort of thing they like to hear an owner say out loud. Your slaves hear it too, of course, and they take it the way it was meant.`, end: "you boasted about it" }; }
            c.rep(200); doc(c, "paternalist", 6); c.hope(3); c.treat(c.subj, "recognition", 5, "you stood by it in public");
            return { text: `You stand by it in public and make no apology for it, so the citizens who'd decided you'd gone soft are now quite sure of it and say so over their drinks, while your household, who heard the same words, take them the other way entirely and hold onto them.`, end: "you stood by it" };
          } },
        { id: "deny", label: "Deny it ever happened",
          run: (c) => { c.standing(-1); c.treat(c.subj, "promise_broken", 6, "you denied it in public"); if (c.subj && kind(deedOf(c)) === "submission") shiftDominion(c.s, c.subj, -12, "you denied it in public");
            return { text: `You say it's a rumor and that's all it is, and most people nod politely and go on believing what they believed before, because a denial from the top of the arcology is about what they expected to hear. ${c.subj ? `${c.sn} knows exactly what happened, of course, and now she knows as well that you'll stand up in front of the whole city and lie about it, which is something she'll be keeping in mind.` : ""}`, end: "you denied it" }; } },
        { id: "source", label: "Find whoever spread it and punish them",
          run: (c) => { const h = ownedAdults(c.s).filter((p) => p.id !== c.subj?.id).sort((a, b) => b.bond.resentment - a.bond.resentment)[0];
            if (h) c.treat(h, "cruelty", 6, "punished for spreading rumors about the owner"); c.security(2); c.standing(-1);
            return { text: `${h ? `It came from ${h.name}, who let it slip to a citizen at the market, and she spends a week in the cellblock thinking about how much she ought to have kept to herself.` : "It came from a citizen who was at the party, so two of your security units call at his apartment and stand in his doorway until he understands, which is a visit he won't forget in a hurry."} After that nobody repeats it anywhere your cameras might hear, though they go on repeating it everywhere else, only more carefully and with a glance over the shoulder first.`, end: "you punished the gossip" }; } },
        { id: "nothing", label: "Say nothing and let them talk",
          run: () => ({ text: `You keep your mouth shut and let it run, and the story gets bigger and wilder for a week or so until something else happens and people move on to that instead, though every so often somebody still brings it up over a drink, the way people do with a good story.`, end: "you let them talk" }) },
      ],
    },
  },
};

const collar: ArcDef = {
  id: "w_collar", title: "The Collar", kind: "world",
  when: (s) => !!s.player.owned_by && !!s.people[s.player.owned_by] && Number(s.story?.flags["deed_owner_enslaved"] ?? 0) > 0,
  subject: (s) => (s.player.owned_by ? s.people[s.player.owned_by] : undefined),
  delay: 2,
  start: "household",
  beats: {
    household: {
      title: (c) => `The household finds out about ${c.sn}`,
      text: (c) => {
        const others = ownedAdults(c.s).filter((p) => p.id !== c.subj?.id);
        const jealous = others.sort((a, b) => read(b).devotion - read(a).devotion)[0];
        return `The household knows, and it didn't take anyone telling them, because ${c.sn} has been sleeping in the master suite and handing out orders at breakfast, and the key on the chain around her neck isn't a hard thing to understand once you've seen it a few mornings running.

${jealous ? `${jealous.name} takes it harder than any of them, and she comes to you when ${c.sn} isn't around, with her arms folded tight across her chest, and asks you straight out, "Is it true, then, that she owns you now, and does that mean the rest of us belong to her as well?"` : "Nobody says a word about it to your face, though you can feel them all thinking it whenever you walk into a room."}`;
      },
      options: [
        { id: "yes", label: "Tell them yes, she owns you, and so they answer to her",
          run: (c) => { if (c.subj) { const rom = romanceOf(c.subj); rom.dominion = Math.max(rom.dominion, 85); } c.household("coercion", 2, "told they answer to her now"); c.set("collar_known", true);
            return { text: `You tell the household at dinner, with ${c.sn} sitting at the head of the table in the place that used to be yours, and nobody eats much after that, though they all sit there until they're dismissed. The next morning they bring their questions to her instead of to you, and she answers them as if she's been doing it for years.`, next: "test", after: 3 }; } },
        { id: "private", label: "Tell them it's between you and her, and nothing changes for them",
          run: (c) => { c.hope(2); if (c.subj) shiftDominion(c.s, c.subj, -5, "you kept it private from the household");
            return { text: `You tell them it's a private matter between the two of you, and that they're still your slaves and she's still one of them as far as they're concerned. ${c.sn} hears about it that night and says nothing at all, and the silence she keeps about it is a good deal heavier than anything she might have said.`, next: "test", after: 3 }; } },
        { id: "back", label: "Take it back",
          run: (c) => { if (!c.subj) return { text: "" }; const rom = romanceOf(c.subj); rom.standing = "favourite"; rom.dominion = Math.min(rom.dominion, -20); c.s.player.owned_by = undefined; c.treat(c.subj, "promise_broken", 10, "you took back the collar you gave her");
            return { text: `You take the key off ${c.sn}'s neck yourself, at breakfast, with the others watching, and she lets you do it without lifting a hand to stop you. Afterwards she keeps her eyes on the table, away from you and away from everyone else as well, and she stays like that until the meal is over.`, end: "you took the collar back" }; } },
      ],
    },
    test: {
      title: (c) => `${c.sn} gives you an order`,
      text: (c) => {
        const p = c.subj;
        const cold = (p?.persona.conscience ?? 0.5) < 0.35;
        return `${c.sn} calls you over to her in front of ${c.flag("collar_known") ? "the whole household" : "two of the house slaves"}, and when you get there she's sitting in your chair in the atrium as though it had always been hers, waiting for you with her legs crossed.

${cold ? `"Kneel," she says, "and take my shoes off. With your teeth." The slaves behind her have gone very still, and every one of them is watching to see whether you'll actually do it.` : `"Kneel," she says, not unkindly, and then, because she can see your face, "I want them to see it, just this once, and then you can get up again and we'll never need to do it in front of them again."`}`;
      },
      options: [
        { id: "kneel", label: "Kneel and do it",
          run: (c) => { if (c.subj) shiftDominion(c.s, c.subj, 12, "you knelt in front of the household"); const rev = reversalOf(c.s); rev.deference = clamp(rev.deference + 8, 0, 100); c.household("recognition", 1, "watched the owner kneel to her");
            return { text: `You kneel on the atrium floor and do it, and it takes longer than you'd like with all of them watching. When you're done she puts her bare foot on your shoulder and leaves it there, and looks round at the others over the top of your head, and nobody in the household ever talks about you in quite the same way again.`, end: "you knelt to her in front of the household" }; } },
        { id: "refuse", label: "Refuse",
          run: (c) => { if (c.subj) { shiftDominion(c.s, c.subj, -20, "you refused her in front of the household"); c.treat(c.subj, "promise_broken", 7, "you refused her in front of the household"); }
            return { text: `You tell her no, in front of all of them, and she looks at you for a long moment before she gets up out of your chair and walks out without a word. The key is still hanging round her neck when she goes, and neither of you could honestly say any more what it's supposed to mean.`, end: "you refused her in front of the household" }; } },
        { id: "alone", label: "Ask her to do this in private instead",
          run: (c) => { if (c.subj) shiftDominion(c.s, c.subj, 4, "she let you keep it private"); c.treat(c.subj, "recognition", 3, "you asked her for privacy and she gave it");
            return { text: `You ask her quietly, so that only she can hear, and she thinks about it for a while before she sends the others out of the atrium, and whatever happens after that happens with nobody else there to watch it.`, end: "she let you keep it private" }; } },
      ],
    },
  },
};

export const DEED_ARCS: ArcDef[] = [talk, collar];
