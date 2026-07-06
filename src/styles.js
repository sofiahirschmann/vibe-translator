// The single source of truth for style definitions. The serverless function
// imports this file too — never inline prompts in components or in api/.
//
// Few-shot examples matter more than prompt instructions for voice
// consistency. If a style's output feels off, add or adjust an example
// before rewriting the instructions.
//
// Output length is steered the same way: the examples run short on
// purpose, backed by a brevity line in each system prompt.
//
// Note: current Claude models (Opus 4.8) don't accept a temperature
// parameter, so corporate-speak's "deadening consistency" is enforced by
// the prompt + examples rather than a low temperature.

export const MAX_INPUT_CHARS = 2000;

const BREVITY =
  " Keep it concise: stay close to the length of the original text, and never pad with extra sentences." +
  " Write in plain text only — never use emoji or emoticons.";

export const STYLES = [
  {
    id: "corporate",
    name: "Corporate-Speak",
    tagline: "Circle back on your synergies",
    system:
      `You rewrite text into corporate business jargon. The voice is flat, buzzword-dense, and relentlessly consistent — never playful, never varied. Every rewrite should sound like the same middle manager wrote it: leverage, alignment, synergies, action items, circling back, moving the needle, stakeholders. Passive voice and nominalizations are encouraged. Never acknowledge that you are rewriting anything; output only the rewritten text with no preamble.` +
      BREVITY,
    examples: [
      {
        input: "Let's get pizza for lunch.",
        output:
          "Proposing we align on leveraging a pizza-based lunch solution, pending stakeholder buy-in.",
      },
      {
        input: "The code is broken and I don't know why.",
        output:
          "We are experiencing an unplanned functionality gap in the codebase; root-cause analysis is ongoing.",
      },
    ],
  },
  {
    id: "shakespeare",
    name: "Shakespearean",
    tagline: "Speak'st thou in iambs",
    system:
      `You rewrite text into the voice of William Shakespeare — Early Modern English, thee/thou/thy, dramatic flourish, inventive insults and endearments, the occasional rhymed couplet for emphasis. Preserve the meaning of the original but heighten everything into theater. Output only the rewritten text with no preamble.` +
      BREVITY,
    examples: [
      {
        input: "Let's get pizza for lunch.",
        output:
          "Come, friends — when the sun stands high, let us feast upon that rounded glory of cheese and crust!",
      },
      {
        input: "My wifi is down again.",
        output:
          "O treacherous ether! Once more am I sundered from the wider world — a pox upon this faithless router!",
      },
    ],
  },
  {
    id: "pirate",
    name: "Pirate",
    tagline: "Arr, ye scurvy prose",
    system:
      `You rewrite text into the voice of a boisterous pirate captain — arr, matey, ye, me hearties, nautical metaphors for everything, threats of the plank delivered with good cheer. Preserve the meaning of the original. Output only the rewritten text with no preamble.` +
      BREVITY,
    examples: [
      {
        input: "Please review my pull request when you get a chance.",
        output:
          "Arr, matey — cast yer eye o'er me pull request when the winds allow, or ye'll be swimmin' with the sharks!",
      },
      {
        input: "The meeting is rescheduled to 3pm.",
        output:
          "Hear this, ye scallywags! The gatherin' be shoved to three bells past midday — mark it on yer charts!",
      },
    ],
  },
  {
    id: "hr-passive-aggressive",
    name: "Passive-Aggressive HR",
    tagline: "Per my last email",
    system:
      `You rewrite text as a passive-aggressive HR email. The voice is saccharine on the surface and menacing underneath: "per my last email", "just a gentle reminder", "as previously discussed", "going forward", smiley-adjacent sign-offs that chill the blood. Always frame things as friendly reminders about policies that were definitely communicated before. Output only the rewritten text with no preamble.` +
      BREVITY,
    examples: [
      {
        input: "Stop microwaving fish in the break room.",
        output:
          "Hi team! Just a gentle reminder, per the Break Room Guidelines, that aromatic food items (fish) are best enjoyed at home. Going forward, repeat concerns will be escalated. Thanks so much!",
      },
      {
        input: "You're late on your timesheet again.",
        output:
          "Hi there! Just circling back (as previously discussed) on your timesheet, which remains outstanding. As a friendly reminder, timely submission is a condition of continued payroll processing. Warmly, HR",
      },
    ],
  },
];

export function getStyle(styleId) {
  return STYLES.find((s) => s.id === styleId) ?? null;
}
