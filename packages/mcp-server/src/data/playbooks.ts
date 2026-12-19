import type { Playbook, PlaybookRuleConstraint, PlatformId, PostType } from "../types.js";
import {
  AUDIT_RULE_IDS,
  HN_SHOW_TITLE_HYPE_CONSTRAINT,
  HN_SHOW_TITLE_LENGTH_CONSTRAINT,
} from "./rules.js";
import { getRuleAttribution } from "./rule-attribution.js";

type HookSet = readonly [string, string, string, string, string];

interface PlatformPlaybook {
  name: string;
  rhythm: string[];
  taboos: string[];
  structures: Record<PostType, string[]>;
  hooks: Record<PostType, HookSet>;
}

const PLAYBOOKS: Record<PlatformId, PlatformPlaybook> = {
  reddit: {
    name: "Reddit",
    rhythm: [
      "Title under ~120 characters: a concrete problem, result, or question. No title case and no teaser.",
      "Short paragraphs of one to three sentences, separated by blank lines. Never post a wall of text.",
      "Aim for 200–500 words. Include the stack, the cost, the timeline, and one thing that failed.",
      "Use bullets only for genuinely list-shaped information; a personal story should read like a story.",
      "Put links at the end with context. The post must still make sense if the link is removed.",
    ],
    taboos: [
      "Undisclosed affiliation or a founder posing as a happy user.",
      "Dropping a link with no participation history in the subreddit.",
      "Asking for upvotes, awards, or feedback that must be positive.",
      "Marketing adjectives, press-release tone, emoji walls, and symmetrical three-item lists.",
      "Reposting the same copy across several subreddits on the same day.",
    ],
    structures: {
      launch: [
        "Scene: the specific moment the problem cost you time, money, or patience.",
        "What it is: one or two sentences, in plain language.",
        "Three to five real use cases, each tied to an action rather than a benefit label.",
        "The obvious objection, answered directly, including the limitation.",
        "How to get it: link, price, trial, support, privacy. One link, at the end.",
        "One specific question you actually want answered.",
      ],
      build_in_public: [
        "The metric or event that changed your mind this week.",
        "What you changed, and the smallest version that tested it.",
        "What broke or stayed flat, with the number if you have one.",
        "What you will try next and what would make you stop.",
        "One question for people who have shipped the same thing.",
      ],
      ask_feedback: [
        "Context in two sentences: what you built and who it is for.",
        "What you already tried; name the version and the result.",
        "The exact question: one decision, not a survey.",
        "The constraint that makes the trade-off hard (time, budget, stack).",
        "What you will do with the answers, stated plainly.",
      ],
      reply: [
        "Acknowledge the specific point, not the whole comment.",
        "Answer it with a fact, a measurement, or a limitation.",
        "If you were wrong, say so and state what changed.",
        "Ask one clarifying question or give one next step.",
        "Do not defend, moralize, or turn the reply into a launch.",
      ],
    },
    hooks: {
      launch: [
        "I spent eight months on a tool nobody asked for. Here is the one thing that made it useful.",
        "I replaced a spreadsheet with 40 lines of code. The spreadsheet was faster.",
        "My side project failed twice before this version worked. Here is what changed.",
        "I got tired of a 45-minute task, so I automated the boring half.",
        "The first version of my tool was useless. The second one saves me an hour a day.",
      ],
      build_in_public: [
        "Month 3: 12 users, $0 revenue, and one feature I should have cut.",
        "I shipped the wrong thing for two weeks. Here is the metric that changed my mind.",
        "What I learned deleting 60% of the code I wrote last month.",
        "A user asked for a feature that would have broken the product. I said no.",
        "My build log: four releases, two rollbacks, and the one thing that stuck.",
      ],
      ask_feedback: [
        "I cannot tell if this onboarding is confusing or if I have stared at it too long.",
        "Which of these two pricing pages would make you close the tab?",
        "Would you use this for this task, or does your current workflow already cover it?",
        "I built the thing I wanted. Now I need to know if anyone else wants it.",
        "Tell me where this workflow breaks. I will take the blunt version.",
      ],
      reply: [
        "That is a fair point. The part I left out is…",
        "I tried that. Here is where it fell apart for me.",
        "You are right about the naming; I will fix it in the next release.",
        "Do you have an example? I want to test whether my assumption holds.",
        "I do not think that is the bottleneck, but I could be wrong. Here is what I measured.",
      ],
    },
  },
  x: {
    name: "X (Twitter)",
    rhythm: [
      "One idea per post. The first line decides whether the rest is read.",
      "Keep a single post under ~280 characters; cut every clause that adds no information or voice.",
      "Use line breaks for pacing, not decoration. One beat per block.",
      "Zero to two hashtags, only if they are native to the topic. Links belong in a reply when possible.",
      "Threads need a promise in post one and a payoff in every post, not a table of contents.",
    ],
    taboos: [
      "Engagement bait: “comment YES”, “follow for more”, “agree?” with no substance.",
      "Hashtag stuffing, keyword salad, and tagging unrelated large accounts.",
      "LinkedIn-style broetry, fake vulnerability, and a humblebrag with a lesson attached.",
      "A vague hook followed by a pitch; readers feel baited and quote-dunk it.",
      "All-caps hype, rocket emojis, and emoji strings used instead of a claim.",
    ],
    structures: {
      launch: [
        "Hook line: one concrete promise, tension, or number.",
        "Second line: what it is, in plain language.",
        "One proof beat: screenshot, metric, failed attempt, or short demo.",
        "One honest limitation or the objection you expect.",
        "A low-friction invitation: question, counterexample request, or link in a reply.",
      ],
      build_in_public: [
        "The result, first: a number, a screenshot, or a blunt lesson.",
        "What you did to get it, in two or three concrete moves.",
        "What did not work, including the cost.",
        "What you will try next; make it falsifiable.",
        "Ask for a counterexample, not applause.",
      ],
      ask_feedback: [
        "The decision you are stuck on, in one line.",
        "The two options, with the trade-off you see.",
        "What you have already tried and what it cost.",
        "The constraint that makes this hard.",
        "Ask for one specific piece of experience, not general thoughts.",
      ],
      reply: [
        "Add one concrete fact, example, or correction.",
        "Keep it shorter than the post you are replying to.",
        "Disagree with the idea, not the person; give the reason.",
        "Do not hijack the thread with your link.",
        "One reply is enough; do not perform generosity.",
      ],
    },
    hooks: {
      launch: [
        "I deleted 80% of my product and it finally made sense.",
        "The feature nobody used was the one I was proudest of.",
        "I built the thing I kept opening a spreadsheet to do.",
        "A user called my onboarding “hostile”. They were right.",
        "I shipped the boring version. It worked better than the clever one.",
      ],
      build_in_public: [
        "Week 6: 41 visitors, 3 signups, and one obvious bug.",
        "I spent $0 on distribution and $400 on a mistake.",
        "The metric I was optimizing was not the one that mattered.",
        "I killed a feature today. Here is the number that decided it.",
        "Three things I got wrong about launching in public.",
      ],
      ask_feedback: [
        "Would you pay for this, or is it a nice-to-have?",
        "Which onboarding step would make you quit?",
        "I have two names and no taste left. Which one is less bad?",
        "What would make this useful enough to open twice a week?",
        "Tell me the first thing that looks like a waste of money.",
      ],
      reply: [
        "That matches what I saw, with one difference:…",
        "I tried that and it broke at…",
        "Fair correction. The part I got wrong was…",
        "What input did you use? I want to reproduce it.",
        "I disagree on the fix, not the diagnosis. Here is why:…",
      ],
    },
  },
  hackernews: {
    name: "Hacker News",
    rhythm: [
      "Plain text. No markdown headings, bold, emoji, or marketing bullets.",
      "Short paragraphs separated by blank lines; lowercase is native.",
      HN_SHOW_TITLE_LENGTH_CONSTRAINT,
      "Lead with what it does and what the reader can do right now, then why you built it.",
      "Numbers need a denominator, a method, and the hardware or workload.",
    ],
    taboos: [
      "A Show HN that is a landing page, waitlist, or signup wall instead of a usable thing.",
      "Asking for upvotes or rallying a voting ring.",
      HN_SHOW_TITLE_HYPE_CONSTRAINT,
      "Reposting a link because the first submission did not get traction.",
      "Undisclosed affiliation or arguing with critics instead of answering the technical point.",
    ],
    structures: {
      launch: [
        "Title: Show HN + name + one literal sentence on what it does.",
        "First paragraph: what it is and the working link, usable without an account.",
        "Why you built it: the specific friction, not the market opportunity.",
        "The technical choice that matters, and the trade-off it forced.",
        "One known limitation and the case it does not handle.",
        "One question you want answered, or an invitation to reproduce the result.",
      ],
      build_in_public: [
        "The concrete change: what shipped, what was removed, what broke.",
        "The measurement, with method and baseline.",
        "The trade-off you chose and the alternative you rejected.",
        "What surprised you, including a failure.",
        "What you will test next and how a reader can falsify it.",
      ],
      ask_feedback: [
        "The question, first, in one sentence.",
        "The context a stranger needs: constraints, versions, what you tried.",
        "The two or three options and their trade-offs.",
        "What you already ruled out and why.",
        "What a useful answer looks like.",
      ],
      reply: [
        "Answer the strongest version of the parent's point.",
        "Add a fact, a measurement, or a concrete counterexample.",
        "Concede the part that is right, explicitly.",
        "Do not turn a comment into a blog post or a pitch.",
        "Leave one next step or one open question.",
      ],
    },
    hooks: {
      launch: [
        "Show HN: I built a deterministic linter for launch copy",
        "Show HN: A local rules engine that catches translationese before you post",
        "Show HN: TransCreate – audit a draft against Reddit and HN norms",
        "Show HN: I got tired of watching good projects die on a bad first paragraph",
        "Show HN: A stdio MCP server for cross-cultural copy review",
      ],
      build_in_public: [
        "I deleted the browser extension and kept the four files that mattered.",
        "What 200 launch posts taught me about the first sentence.",
        "We measured onboarding. The drop-off was not where we thought.",
        "A postmortem of the feature I spent six weeks building for nobody.",
        "The rule I use to decide whether a side project deserves another month.",
      ],
      ask_feedback: [
        "Ask HN: How do you review a launch post before publishing?",
        "Ask HN: What makes you close a Show HN in the first ten seconds?",
        "Ask HN: Is a deterministic copy linter useful, or is this a solved problem?",
        "Ask HN: How do you test whether a post is too salesy for a community?",
        "Ask HN: What would make you trust a cross-cultural writing tool?",
      ],
      reply: [
        "That is a real limitation. Here is the case it does not handle.",
        "I measured that differently. My baseline was…",
        "Fair. The trade-off I chose was…",
        "Can you share the input that broke it? I would like to reproduce it.",
        "I agree with the diagnosis, not the fix. Here is why.",
      ],
    },
  },
  producthunt: {
    name: "Product Hunt",
    rhythm: [
      "Tagline ~60 characters: the user, the job, the outcome. No adjectives.",
      "Short description ~260 characters: the workflow you replace, then the mechanism.",
      "First comment 400–1,500 characters: who you are, why this exists, what changed today.",
      "Three to five benefit-led bullets, each starting with a verb and containing a concrete detail.",
      "One link plus the product page. State pricing, availability, and support plainly.",
    ],
    taboos: [
      "Asking for upvotes, organizing vote pods, or trading launches with other makers.",
      "Pure hype with no demo, no pricing, and no explanation of how it works.",
      "Using “AI-powered” as the only differentiator.",
      "Fake scarcity, fake launch-day discounts, or a waitlist hiding an unfinished product.",
      "Ignoring comments or replying with canned marketing lines.",
    ],
    structures: {
      launch: [
        "Tagline: one concrete job, no adjectives.",
        "Description: the workflow you replace or repair, the mechanism, the outcome.",
        "Gallery: a real demo GIF or before/after screenshot first, logo second.",
        "First comment: who you are, why this exists, what changed today.",
        "One honest limitation and the feedback you actually need.",
        "One specific invitation: try one workflow, tell us where it breaks.",
      ],
      build_in_public: [
        "The before/after: what the product did last month and what it does now.",
        "The user signal that caused the change, quoted or paraphrased.",
        "What you removed, not only what you added.",
        "The limitation that remains.",
        "What you will ship next and what would make you stop.",
      ],
      ask_feedback: [
        "The decision: one workflow or one pricing choice.",
        "The two options and the trade-off.",
        "What you already tested and with whom.",
        "The constraint that makes the trade-off real.",
        "Ask for one specific behavior, not general encouragement.",
      ],
      reply: [
        "Thank the person once, by name if relevant.",
        "Answer the specific point, then add one limitation or timing detail.",
        "If you cannot do it, say why plainly; “we'll consider it” is not a decision.",
        "Do not paste the same reply across comments.",
        "Invite one follow-up test or a concrete use case.",
      ],
    },
    hooks: {
      launch: [
        "We built the tool we needed and could not find.",
        "Two people, one spreadsheet, and a launch we nearly cancelled.",
        "We got the first version wrong. Here is what the second one does.",
        "We are launching a copy checker for founders who hate marketing.",
        "We spent a year on the rules. The product is the boring part.",
      ],
      build_in_public: [
        "We shipped 14 versions in 30 days. Three of them mattered.",
        "A user asked for the feature we had just deleted. Here is what we did.",
        "Our activation rate doubled when we removed one step.",
        "The pricing page we launched with was wrong. Here is the evidence.",
        "What we learned from 42 support conversations.",
      ],
      ask_feedback: [
        "Which of these two onboarding flows would you finish?",
        "Would you pay $9 for this, or is it a free-tier tool?",
        "What would make you recommend this to another maker?",
        "Where does this workflow break for your team?",
        "Which screenshot makes the product look more real?",
      ],
      reply: [
        "That is a fair concern. Here is what we changed because of it.",
        "We tested that and it did not hold for our users. Here is the number.",
        "You are right; the current version does not cover that case.",
        "Would you be willing to try the next build and tell us if it holds?",
        "We cannot do that yet. The reason is…",
      ],
    },
  },
  devto: {
    name: "Dev.to",
    rhythm: [
      "Title ~128 characters: the concrete problem and outcome, searchable and literal.",
      "Open with the symptom and the environment: versions, OS, framework, error.",
      "Show the failing code, then the fix, then the output. Keep blocks runnable in isolation.",
      "Aim for 600–2,000 words in a tutorial; use headings, not a wall of prose.",
      "At most four literal tags. Canonical URL when cross-posting; disclose product links.",
    ],
    taboos: [
      "A thin announcement wrapped around a product link.",
      "Clickbait titles such as “You won't believe”, “Top 10”, or “This one trick”.",
      "Undisclosed affiliate links, sponsorships, or referral codes.",
      "Tag stuffing with unrelated or trending tags.",
      "Asking for follows, newsletter signups, or claps in the body.",
    ],
    structures: {
      launch: [
        "Title: the problem and the outcome, searchable and literal.",
        "Symptom and environment: version, stack, error, what the reader would see.",
        "The naive fix and why it failed, with code.",
        "The working fix and the output, in a short runnable block.",
        "The trade-off or limitation you hit.",
        "Disclose that you built the product, put the link after the technique, and ask one question.",
      ],
      build_in_public: [
        "The change and the metric, first.",
        "The environment and the constraint that made it hard.",
        "The implementation, with a short code block.",
        "What broke and how you detected it.",
        "What you would do differently next time.",
      ],
      ask_feedback: [
        "The problem and the stack, in two sentences.",
        "The approaches you tried, with code or commands.",
        "The specific decision you are stuck on.",
        "The constraint that rules out the obvious answer.",
        "What a useful answer would let you do next.",
      ],
      reply: [
        "Confirm whether it reproduces, with versions.",
        "Give the minimal repro or the next checkpoint.",
        "State the decision: fix, won't fix, upstream, or need info.",
        "Link the relevant issue or commit, not your product.",
        "State what would justify reopening.",
      ],
    },
    hooks: {
      launch: [
        "How I built a deterministic launch-copy linter in TypeScript",
        "I replaced my browser extension with an MCP server. Here is the architecture.",
        "What I learned shipping a rules engine with no LLM dependency",
        "A two-pass workflow for catching translationese before publishing",
        "Building a local-first text audit tool with Node 22 and zod",
      ],
      build_in_public: [
        "I deleted 80% of my code and cut the build time in half",
        "The bug that only appeared on Node 22",
        "What 200 launch posts taught me about the first paragraph",
        "I measured my onboarding. The drop-off was in the last step.",
        "A postmortem of the feature I built for nobody",
      ],
      ask_feedback: [
        "Is a deterministic copy linter useful, or is this solved?",
        "How do you test a post for translationese?",
        "Would you use an MCP server for copy review?",
        "What would make this workflow worth installing?",
        "Where does this architecture break at scale?",
      ],
      reply: [
        "This reproduces on 22.12 with the same stack. Here is the minimal case.",
        "Thanks for the report. I can fix it if you can share the version.",
        "That is the expected behavior, but the error message is bad. I will change it.",
        "This is upstream; here is the issue link.",
        "Fair point. The trade-off I chose was…",
      ],
    },
  },
};

const NOTES = [
  "Community-specific rules override this playbook. If the user names a subreddit, check its sidebar and pinned posts.",
  "The hooks are structural examples, not copy to paste. Replace the bracketed specifics with facts from the draft.",
  "Never invent a number, customer, or anecdote to make a hook land.",
];

/**
 * Playbook lines that are also enforced by `audit_social_post`. The shared rule id is the
 * bridge: the same string appears on the constraint entry here and on the audit issue.
 */
const PLAYBOOK_RULE_CONSTRAINTS: Partial<
  Record<PlatformId, readonly Omit<PlaybookRuleConstraint, "attribution">[]>
> = {
  hackernews: [
    {
      ruleId: AUDIT_RULE_IDS.hnShowTitleLength,
      section: "formattingRhythm",
      text: HN_SHOW_TITLE_LENGTH_CONSTRAINT,
    },
    {
      ruleId: AUDIT_RULE_IDS.hnShowTitleHype,
      section: "communityTaboos",
      text: HN_SHOW_TITLE_HYPE_CONSTRAINT,
    },
  ],
};

export function getPlaybook(platform: PlatformId, postType: PostType): Playbook {
  const entry = PLAYBOOKS[platform];
  const hooks = entry.hooks[postType];
  return {
    platform,
    platformName: entry.name,
    postType,
    narrativeStructure: entry.structures[postType],
    formattingRhythm: entry.rhythm,
    communityTaboos: entry.taboos,
    ruleConstraints: [...(PLAYBOOK_RULE_CONSTRAINTS[platform] ?? [])].map((constraint) => ({
      ...constraint,
      attribution: getRuleAttribution(constraint.ruleId, platform),
    })),
    hooks: [...hooks],
    notes: NOTES,
  };
}

export const PLAYBOOK_PLATFORMS: readonly PlatformId[] = Object.keys(PLAYBOOKS) as PlatformId[];
