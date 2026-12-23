/**
 * THE SHELL — nine destinations, one of which is a story.
 *
 * The old game was a hypertext: every screen was a passage, every action was a link that replaced
 * the page, and finding out what a slave was actually like meant walking a tree of them. Warp is a
 * console with a scene attached. You are always one tap from the roster, the arcology, the week and
 * the story, and nothing ever navigates away from what you were reading.
 */
import WarRoom from "./views/WarRoom";
import { useEffect, useRef, useState, type ReactNode, type WheelEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayout, type Layout } from "./lib/layout";
import {
  Building2, BedDouble, Users, Contact, Play, Landmark, ScrollText, ShoppingBag, ClipboardList, Settings as Cog, FileText, UserRound, Wand2, Globe2, BookOpen, Scale, GitCompareArrows, Earth, Dna, Newspaper, Swords } from "lucide-react";
import type { SaveState } from "./engine/types";
import { GameProvider, useGame } from "./lib/game";
import { listSaves, getSave } from "./store";
import { onRateWait } from "./llm";
import { cx } from "./lib/ui";
import Start from "./views/Start";
import Penthouse from "./views/Penthouse";
import Roster from "./views/Roster";
import Scene from "./views/Scene";
import ArcologyView from "./views/Arcology";
import City from "./views/City";
import Doctrine from "./views/Doctrine";
import Market from "./views/Market";
import Orders from "./views/Orders";
import Report from "./views/Report";
import SettingsView from "./views/Settings";
import You from "./views/You";
import Journal from "./views/Journal";
import Ending from "./views/Ending";
import Cheats from "./views/Cheats";
import Society from "./views/Society";
import Compare from "./views/Compare";
import World from "./views/World";
import Genome from "./views/Genome";
import Feed, { FeedTicker } from "./views/Feed";
import Others from "./views/Others";
import YourRoomView from "./views/YourRoom";
import { Held, HandToast } from "./lib/hand";
import { unread as feedUnread } from "./engine/feed";

export type Route = "penthouse" | "yours" | "feed" | "people" | "others" | "story" | "scene" | "city" | "society" | "compare" | "world" | "war" | "genome" | "arcology" | "doctrine" | "market" | "orders" | "report" | "you" | "cheats" | "settings";

const NAV: { id: Route; label: string; icon: typeof Building2 }[] = [
  { id: "penthouse", label: "Penthouse", icon: Building2 },
  { id: "yours", label: "Your room", icon: BedDouble },
  { id: "feed", label: "Feed", icon: Newspaper },
  { id: "people", label: "People", icon: Users },
  { id: "others", label: "Others", icon: Contact },
  { id: "story", label: "Story", icon: BookOpen },
  { id: "scene", label: "Scene", icon: Play },
  { id: "city", label: "City", icon: Globe2 },
  { id: "society", label: "Society", icon: Scale },
  { id: "compare", label: "Compare", icon: GitCompareArrows },
  { id: "world", label: "World", icon: Earth },
  { id: "war", label: "War Room", icon: Swords },
  { id: "genome", label: "Genome", icon: Dna },
  { id: "arcology", label: "Arcology", icon: Landmark },
  { id: "doctrine", label: "Doctrine", icon: ScrollText },
  { id: "market", label: "Market", icon: ShoppingBag },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "report", label: "Week", icon: FileText },
  { id: "you", label: "You", icon: UserRound },
  { id: "cheats", label: "Cheats", icon: Wand2 },
  { id: "settings", label: "Settings", icon: Cog },
];

/** Money in the header: in full while it fits a phone, then 12.4M, 3.1B, 40,001T. A cheated
 *  fortune printed in full pushed the settings button off the edge of the screen. */
function shortMoney(n: number): string {
  const a = Math.abs(n);
  if (a < 1e7) return Math.round(n).toLocaleString();
  const [d, u] = a >= 1e12 ? [1e12, "T"] : a >= 1e9 ? [1e9, "B"] : [1e6, "M"];
  const v = n / d;
  return `${Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1)}${u}`;
}

export default function App() {
  const [save, setSave] = useState<SaveState | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    (async () => {
      const saves = await listSaves();
      const last = localStorage.getItem("warp-last");
      const pick = (last && saves.find((s) => s.id === last)) || saves[0];
      if (pick) {
        const loaded = await getSave(pick.id);
        if (loaded) setSave(loaded);
      }
      setBooting(false);
    })();
  }, []);

  if (booting) return <div className="h-dvh grid place-items-center dim">…</div>;
  if (!save) return <Start onStart={(s) => { localStorage.setItem("warp-last", s.id); setSave(s); }} />;

  return (
    <GameProvider initial={save}>
      <Shell onSwitch={() => setSave(null)} />
    </GameProvider>
  );
}

/**
 * Five tabs, every screen inside one of them.
 *
 * Seventeen screens and all of them in use: a bar of five with a "More" drawer hid twelve of them
 * behind a tap and a hunt. Each tab is now a family, and the family's screens sit as tabs across
 * the top, so any screen is two taps away and the one you were on in each family is remembered.
 * Settings and Cheats are a gear in the header, since they are not places in the arcology.
 */
type Group = { id: string; label: string; icon: typeof Building2; routes: Route[] };
const GROUPS: Group[] = [
  { id: "home", label: "Home", icon: Building2, routes: ["penthouse", "yours", "feed", "report"] },
  { id: "people", label: "People", icon: Users, routes: ["people", "others", "orders", "you", "genome"] },
  { id: "story", label: "Story", icon: BookOpen, routes: ["story", "scene"] },
  { id: "city", label: "City", icon: Globe2, routes: ["city", "arcology", "society", "doctrine", "world", "war", "compare"] },
  { id: "market", label: "Market", icon: ShoppingBag, routes: ["market"] },
];
const SYSTEM: Group = { id: "system", label: "Settings", icon: Cog, routes: ["settings", "cheats"] };
const groupOf = (r: Route) => GROUPS.find((g) => g.routes.includes(r)) ?? SYSTEM;
/** The name a screen goes by in its family's tab row, where it differs from the rail. */
const SHORT: Partial<Record<Route, string>> = { penthouse: "Today", report: "Week" };
/** Your room is only a place once someone keeps you in it. */
const shown = (s: SaveState, r: Route) => r !== "yours" || (!!s.player.owned_by && !!s.reign && !s.reign.ended);
const labelOf = (r: Route) => SHORT[r] ?? NAV.find((n) => n.id === r)!.label;

/** Screens that lay out side by side. The scene is its own full-height thing; People and the City
 *  are a list with a detail and a sticky map, which columns would cut in half. */
const FLOWS = (r: Route) => !["scene", "people", "city"].includes(r);

/**
 * THE PAGE, LAID OUT. Columns let the cards flow side by side; the strip flows them into columns down
 * the height of the window and scrolls sideways. In the strip the wheel moves it sideways, unless the
 * pointer is over something that still has scrolling of its own to do, so a mouse with no sideways
 * wheel still gets around.
 */
function Flow({ layout, children }: { layout: Layout; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const measure = () => {
    const el = ref.current;
    if (!el || layout !== "strip") return;
    const left = el.scrollLeft > 8, right = el.scrollLeft + el.clientWidth < el.scrollWidth - 8;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  };
  useEffect(() => { measure(); const id = setInterval(measure, 800); return () => clearInterval(id); }, [layout]);
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (layout !== "strip" || !el || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) return;
    let n = e.target as HTMLElement | null;
    while (n && n !== el) {
      const canScroll = n.scrollHeight > n.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowY);
      if (canScroll && ((e.deltaY > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1) || (e.deltaY < 0 && n.scrollTop > 0))) return;
      n = n.parentElement;
    }
    el.scrollLeft += e.deltaY;
  };
  const page = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  if (layout === "stack") return <>{children}</>;
  return (
    <div className="relative h-full">
      <div ref={ref} className={cx("flow", `flow-${layout}`)} onWheel={onWheel} onScroll={measure}>{children}</div>
      {layout === "strip" && edge.left ? <button className="strip-arrow left" aria-label="scroll left" onClick={() => page(-1)}><ChevronLeft size={18} /></button> : null}
      {layout === "strip" && edge.right ? <button className="strip-arrow right" aria-label="scroll right" onClick={() => page(1)}><ChevronRight size={18} /></button> : null}
    </div>
  );
}

/** A line at the top while a rate-limited call waits to try again, so the screen isn't just stuck. */
function RateNotice() {
  const [wait, setWait] = useState<{ until: number; status: number; model: string } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => onRateWait((ms, status, model) => setWait({ until: Date.now() + ms, status, model })), []);
  useEffect(() => { if (!wait) return; const id = setInterval(() => { if (Date.now() > wait.until) setWait(null); tick((n) => n + 1); }, 500); return () => clearInterval(id); }, [wait]);
  if (!wait) return null;
  return (
    <div className="px-4 py-1.5 text-[13px]" style={{ background: "var(--accent-soft)", color: "var(--warn)" }}>
      {wait.status === 429 ? `${wait.model} is rate-limiting requests` : `${wait.model} is overloaded`}; trying again in {Math.max(0, Math.ceil((wait.until - Date.now()) / 1000))}s.
    </div>
  );
}

function Shell({ onSwitch }: { onSwitch: () => void }) {
  const { save, rev } = useGame();
  const { layout, nav } = useLayout();
  const [route, setRouteState] = useState<Route>("penthouse");
  const [last, setLast] = useState<Record<string, Route>>({});
  const group = groupOf(route);
  const setRoute = (r: Route) => {
    setRouteState(r);
    setLast((l) => ({ ...l, [groupOf(r).id]: r }));
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "instant" });
  };
  /** A tab goes back to the screen you left in it; tapping the tab you are on goes to its first. */
  const openGroup = (g: Group) => setRoute(g.id === group.id ? g.routes[0] : last[g.id] ?? g.routes[0]);
  const unseen = save.notifications.filter((n) => !n.seen).length + save.events.length + (save.asks?.length ?? 0);

  return (
    <div className={cx("shell", `nav-${nav}`, `layout-${layout}`)} key={rev === -1 ? 1 : undefined}>
      <header className="topbar shrink-0">
        <div className="px-4 pt-2.5 pb-2 flex items-center gap-3">
          <div className="min-w-0 shrink-0">
            <div className="font-display text-[15px] leading-tight truncate">{save.arcology.name}</div>
            <div className="text-[12px] dim font-mono">week {save.arcology.week} · {save.scene.time.replace(/^Week \d+, /, "")}</div>
          </div>
          {/* The families, across the top on a desk: the rail's job, without the rail's width. */}
          {nav === "top" ? (
            <nav className="topnav hidden md:flex items-center gap-1 ml-4 min-w-0 overflow-x-auto no-scrollbar">
              {[...GROUPS, SYSTEM].map((g) => (
                <button key={g.id} className={cx("topnav-btn", group.id === g.id && "on")} onClick={() => openGroup(g)}>
                  <g.icon size={15} strokeWidth={group.id === g.id ? 2.1 : 1.7} />
                  <span>{g.label}</span>
                  {g.id === "home" && unseen ? <span className="count">{unseen > 9 ? "9+" : unseen}</span> : null}
                </button>
              ))}
              <button className="topnav-btn" onClick={onSwitch} title="new game, or load another save">saves</button>
            </nav>
          ) : null}
          <div className="ml-auto flex items-center gap-3 font-mono text-[14px] min-w-0">
            <span className="truncate" title={`¤${Math.round(save.arcology.cash).toLocaleString()}`} style={{ color: save.arcology.cash < 0 ? "var(--danger)" : "var(--text-hi)" }}>
              ¤{shortMoney(save.arcology.cash)}
            </span>
            <span className="dim truncate">rep {shortMoney(save.arcology.rep)}</span>
            <button className={cx("iconbtn md:hidden shrink-0", group.id === "system" && "acc")} aria-label="Settings" onClick={() => setRoute(group.id === "system" ? "penthouse" : last.system ?? "settings")}>
              <Cog size={17} strokeWidth={1.8} />
            </button>
          </div>
        </div>
        {group.routes.length > 1 ? (
          <div className="segtabs px-4 flex gap-5 overflow-x-auto no-scrollbar" role="tablist">
            {group.routes.filter((r) => shown(save, r)).map((r) => (
              <button key={r} role="tab" aria-selected={route === r} className={cx("segtab", route === r && "on")} onClick={() => setRoute(r)}>
                {labelOf(r)}
                {(r === "penthouse" && unseen) || (r === "feed" && route !== "feed" && feedUnread(save)) ? <span className="dot" /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <RateNotice />
      <div className="flex-1 flex min-h-0">
        <nav className={cx("rail hidden flex-col gap-0.5 p-2 w-[172px] shrink-0 overflow-y-auto", nav === "rail" && "md:flex")}>
          {[...GROUPS, SYSTEM].map((g) => (
            <div key={g.id} className="mb-2">
              <div className="text-[12px] font-medium dim px-3 pt-1 pb-1">{g.label}</div>
              {g.routes.filter((r) => shown(save, r)).map((r) => {
                const n = NAV.find((x) => x.id === r)!;
                return (
                  <button key={r} className={cx("railbtn", route === r && "on")} onClick={() => setRoute(r)}>
                    <n.icon size={15} strokeWidth={1.8} />
                    {labelOf(r)}
                    {r === "penthouse" && unseen ? <span className="ml-auto chip on">{unseen}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
          <button className="railbtn mt-auto" onClick={onSwitch} title="new game, or load another save">new game / saves</button>
        </nav>

        <main className={cx("flex-1 min-w-0", layout === "strip" && FLOWS(route) ? "overflow-hidden" : "overflow-y-auto")}>
          <div className={cx("mx-auto w-full page", route === "scene" ? "max-w-3xl h-full" : layout === "stack" || !FLOWS(route) ? "max-w-5xl p-4 sm:p-6" : layout === "strip" ? "h-full px-4 sm:px-6 pt-4" : "max-w-[1680px] p-4 sm:p-6")}>
          <Flow layout={FLOWS(route) ? layout : "stack"}>
            {route === "penthouse" && <Penthouse go={setRoute} />}
            {route === "yours" && <YourRoomView />}
            {route === "feed" && <Feed />}
            {route === "people" && <Roster />}
            {route === "others" && <Others />}
            {route === "story" && <Journal />}
            {route === "scene" && <Scene />}
            {route === "city" && <City />}
            {route === "society" && <Held domain="laws" soft><Society /></Held>}
            {route === "compare" && <Compare />}
            {route === "world" && <Held domain="war"><World /></Held>}
            {route === "war" && <Held domain="war"><WarRoom /></Held>}
            {route === "genome" && <Held domain="money"><Genome /></Held>}
            {route === "arcology" && <Held domain="money"><ArcologyView /></Held>}
            {route === "doctrine" && <Held domain="laws"><Doctrine /></Held>}
            {route === "market" && <Held domain="money"><Market /></Held>}
            {route === "orders" && <Held domain="people"><Orders /></Held>}
            {route === "report" && <Report onEvents={()=>setRoute("penthouse")} />}
            {route === "you" && <You />}
            {route === "cheats" && <Cheats />}
            {route === "settings" && <SettingsView onSwitch={onSwitch} />}
          </Flow>
          </div>
        </main>
      </div>

      <nav className="tabbar md:hidden flex shrink-0">
        {GROUPS.map((g) => (
          <button key={g.id} className={cx("tab flex-1 pt-2 pb-1.5 grid place-items-center gap-0.5", group.id === g.id ? "acc" : "dim")} onClick={() => openGroup(g)}>
            <span className="relative">
              <g.icon size={20} strokeWidth={group.id === g.id ? 2.1 : 1.7} />
              {g.id === "home" && unseen ? <span className="badge">{unseen > 9 ? "9+" : unseen}</span> : null}
            </span>
            <span className="text-[12px] font-medium">{g.label}</span>
          </button>
        ))}
      </nav>

      <Ending onNewRun={onSwitch} />
      <FeedTicker />
      <HandToast />
    </div>
  );
}
