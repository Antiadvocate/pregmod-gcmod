import { check } from "./harness";
import { slopSlips } from "../src/engine/slop";

const bad = `When you've cleaned her out she lets your head go and swings her feet down and sits up, and she looks at Bram and then she looks at you, and her mouth goes crooked. "There's a thing I want to say," she says. "And I want to say it to both of you at once, because I'm not going to say it twice." She's got her hand flat on the mattress and her chin up. "He's bigger than you, Master," she says, and she says it plain. "I'm sorry. But he is. And I like it. That's not — I'm not saying it to be cruel. I'm saying it so you know where you stand." Bram's eyes go to you and stay there, and he's got that slow look on his face like he's waiting, and you wait, and she waits, and nobody moves.`;
const slips = slopSlips(bad);
check("narration strung on and after and is sent back", slips.some((x) => /runs on "and"/.test(x)), slips);
check("so is speech that announces and explains itself", slips.some((x) => /announces what they're about to say/.test(x)));
check("and a tag that says how a line was said", slips.some((x) => /dialogue tag/.test(x)));
const ok = `She lets your head go. Her feet swing down off the bed and she sits up, looking from Bram to you.\n\n"He's bigger than you, Master." She doesn't look sorry. "I like it."\n\nBram says nothing. He watches you.`;
check("plain writing passes", !slopSlips(ok).length, slopSlips(ok));
check("narration on both sides of a line isn't glued into one long sentence", !slopSlips(`She takes his arm and rubs it and hums, "Hold still," and he laughs and lets her and looks away.`).length);
