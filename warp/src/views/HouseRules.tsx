/**
 * THE HOUSE RULES, on screen: what your slaves may do with each other and with themselves, the
 * way the original set release, consent and relationships for the whole house. See engine/houserules.
 */
import { useGame } from "../lib/game";
import { Card, Chip, Section } from "../lib/ui";
import { RULE_LABEL, rulesFor, rulesOf, type SlaveRules } from "../engine/houserules";

const GROUPS: { key: keyof SlaveRules; title: string; note: string }[] = [
  { key: "between", title: "Events between your slaves", note: "What goes on between them that reaches you: the household's week, the disputes they bring you, the goings-on written up each week. With this off, you hear nothing about any of it." },
  { key: "release", title: "Release", note: "Who she may get off with. A slave who's allowed to see to herself, or to the other girls, isn't left wound up all week waiting on you." },
  { key: "consent", title: "Consent between slaves", note: "Whether one of your slaves may take another who doesn't want it. This only matters when they're allowed to fuck each other." },
  { key: "relationships", title: "Relationships between slaves", note: "What they're allowed to be to each other. Lovers need release together too." },
  { key: "speech", title: "Speech", note: "When they may speak to you. Only when spoken to means she never starts a conversation, raises a problem or asks you for anything; she answers when you speak to her." },
  { key: "mobility", title: "Moving around the house", note: "Whether they wander the house on their own time, or stay in their room or at their work." },
  { key: "outsiders", title: "People outside the household", note: "Who else may talk to your slaves or touch them. A slave whose job is people (a whore, an idol, your secretary) goes as far as her job does, whatever this says." },
];

export function HouseRulesPanel() {
  const { save, mutate } = useGame();
  const r = rulesOf(save);
  const set = <K extends keyof SlaveRules>(k: K, v: SlaveRules[K]) => mutate((s) => { rulesOf(s)[k] = v; });
  const sexOff = r.between === "sexual" && r.release !== "slaves";
  return (
    <Section title="House rules">
      <div className="grid gap-2.5">
        {GROUPS.map((g) => {
          const labels = RULE_LABEL[g.key] as Record<string, string>;
          const dim = g.key === "consent" && r.release !== "slaves";
          return (
            <Card key={g.key} className={dim ? "opacity-60" : undefined}>
              <div className="text-[14px] font-medium mb-1">{g.title}</div>
              <p className="text-[13px] dim mb-2.5">{g.note}</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(labels).map(([v, label]) => (
                  <Chip key={v} on={r[g.key] === v} tone={g.key === "consent" && v === "not_required" ? "bad" : undefined} onClick={() => set(g.key, v as SlaveRules[typeof g.key])}>{label}</Chip>
                ))}
              </div>
              {g.key === "between" && sexOff ? <p className="text-[13px] mt-2 warn">Release is set so they can't fuck each other, so nothing sexual between them comes up until release allows it.</p> : null}
            </Card>
          );
        })}
        <Card>
          <div className="text-[14px] font-medium mb-1">Citizens</div>
          <p className="text-[13px] dim mb-2.5">Whether free people in the arcology may come to you with offers, complaints, petitions and cases for the court. Closed, the AI handles them and you never hear about it.</p>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={(save.citizen_access ?? "closed") === "closed"} onClick={() => mutate((s) => { s.citizen_access = "closed"; })}>Closed to them</Chip>
            <Chip on={save.citizen_access === "open"} onClick={() => mutate((s) => { s.citizen_access = "open"; })}>They may come to you</Chip>
          </div>
        </Card>
        <Card>
          <div className="text-[14px] font-medium mb-1">Citizens' slaves</div>
          <p className="text-[13px] dim mb-2.5">Whether citizens may own slaves of their own. Off, yours are the only slaves in the arcology, and nothing in the city is about anyone else's.</p>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={(save.citizen_slaves ?? "no") === "no"} onClick={() => mutate((s) => { s.citizen_slaves = "no"; })}>Only mine</Chip>
            <Chip on={save.citizen_slaves === "yes"} onClick={() => mutate((s) => { s.citizen_slaves = "yes"; })}>Citizens may own slaves</Chip>
          </div>
        </Card>
      </div>
    </Section>
  );
}

/** One slave's own rules: each rule as the house has it, or set differently for her. */
export function HerRules({ person }: { person: string }) {
  const { save, mutate } = useGame();
  const p = save.people[person];
  if (!p) return null;
  const house = rulesOf(save);
  const mine = rulesFor(save, p);
  const own = p.rules ?? {};
  const set = <K extends keyof SlaveRules>(k: K, v: SlaveRules[K] | undefined) => mutate((s) => {
    const q = s.people[person];
    if (!q) return;
    const r = { ...(q.rules ?? {}) };
    if (v === undefined) delete r[k]; else r[k] = v;
    q.rules = Object.keys(r).length ? r : undefined;
  });
  const first = p.name.split(" ")[0];
  return (
    <Section title={`${first}'s rules`}>
      <p className="text-[13px] dim mb-2.5">Each rule is the house rule unless you set it differently for her.</p>
      <div className="grid gap-2.5">
        {GROUPS.map((g) => {
          const labels = RULE_LABEL[g.key] as Record<string, string>;
          const ownSet = own[g.key] !== undefined;
          return (
            <Card key={g.key}>
              <div className="text-[14px] font-medium mb-2">{g.title}</div>
              <div className="flex flex-wrap gap-1.5">
                <Chip on={!ownSet} onClick={() => set(g.key, undefined)}>{`As the house: ${labels[house[g.key] as string]}`}</Chip>
                {Object.entries(labels).map(([v, label]) => (
                  <Chip key={v} on={ownSet && mine[g.key] === v} tone={g.key === "consent" && v === "not_required" ? "bad" : undefined} onClick={() => set(g.key, v as SlaveRules[typeof g.key])}>{label}</Chip>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </Section>
  );
}
