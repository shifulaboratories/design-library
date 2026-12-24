/** What a new library can begin with. Everything here can be changed or removed afterwards. */
import type { Draft } from "./types";

/** Sets of Shifu components, by what the company is making. */
export const COMPONENT_SETS: { slug: string; title: string; description: string; names: string[] }[] = [
  {
    slug: "basics",
    title: "The basics",
    description: "Buttons, inputs, cards, menus and dialogs. What almost every page needs.",
    names: ["button", "badge", "card", "input", "avatar", "progress", "switch", "select", "tabs", "dialog", "dropdown-menu", "tooltip"],
  },
  {
    slug: "website",
    title: "A website",
    description: "Navigation, hero, features, pricing, questions and footer.",
    names: ["button", "navbar", "hero", "feature-grid", "logo-cloud", "pricing", "testimonial-wall", "faq", "cta-banner", "site-footer"],
  },
  {
    slug: "app",
    title: "A product or dashboard",
    description: "App frame, tables, charts, settings and sign-in.",
    names: ["app-shell", "stat-card", "line-chart", "bar-chart", "data-grid", "activity-feed", "settings-layout", "auth-form", "command-dialog", "toast-stack", "file-upload", "date-picker"],
  },
];

/** `look` is enough to draw the setup page in a style before it has been fetched. */
export const STYLES = [
  { slug: "soft", title: "Soft", description: "Quiet greys, white cards, pill buttons.", look: ["#fafafa", "#18181b", "#18181b", "#fafafa", "14px", "Inter"] },
  { slug: "cobalt", title: "Cobalt", description: "Crisp white and one sure blue.", look: ["#f6f6f7", "#0f1115", "#164cf4", "#ffffff", "14px", "Inter"] },
  { slug: "editorial", title: "Editorial", description: "Warm paper, black ink, big serifs.", look: ["#f7f5f0", "#121212", "#121212", "#f7f5f0", "0px", "Fraunces"] },
  { slug: "field", title: "Field", description: "Deep green, large and friendly.", look: ["#f3f5f4", "#0f1d1a", "#0e5c48", "#ffffff", "16px", "Figtree"] },
  { slug: "console", title: "Console", description: "Near black, tight and technical.", look: ["#0b0b0d", "#ececef", "#ececef", "#0b0b0d", "6px", "Geist"] },
];

const text = (s: string) => s.trim().replace(/^ {4}/gm, "");
const own = { tags: [] as string[], source: null, license: null, shareable: true };

export const GUIDANCE: Draft[] = [
  {
    ...own,
    kind: "guide",
    name: "house-rules",
    title: "House rules",
    description: "Read before every build. Make these your own.",
    tags: ["rules"],
    data: {
      always: true,
      content: text(`
    ## Start with the reader
    - Know who will look at this, where, and what they need to decide or do. Put the answer to that first.
    - Let the content choose the layout. A comparison goes side by side on one scale, a change over time runs left to right, and exact figures go in a table.
    - Each part of a page makes one point. Two parts that say the same become one.

    ## Put it together
    - Look in the library before writing a component. If something close exists, use it and pass it different content.
    - One main action per screen. Everything else is quieter.
    - Use the style's colours, corners, shadows and fonts. Never write a colour straight into the code.
    - Leave more space between groups than inside them. Line things up on one left edge.

    ## Make it work for everyone
    - Everything clickable is a button or a link, can be reached with Tab and shows where the focus is.
    - Text has a contrast of at least 4.5 to 1. Colour is never the only sign of a state.
    - It works at 360 pixels wide, with no sideways scrolling.
    - Animations stop for people who ask for less motion.

    ## Finish it
    - Draw the loading, empty and error states, not only the full one.
    - Use real words and believable numbers. No lorem ipsum. <!-- check: /lorem ipsum/i -->
    - Never make up a number, a customer, a quote or a logo. Leave it out, or say that it is an example.
    `),
    },
  },
  {
    ...own,
    kind: "guide",
    name: "patterns-to-avoid",
    title: "Patterns to avoid",
    description: "What makes a page look generated. Read before every build.",
    tags: ["rules", "generic"],
    data: {
      always: true,
      content: text(`
    These show up when nobody made a decision. Leave them out unless the style or the person asks for them. When you catch one, rebuild that part so it isn't needed. Making it smaller or paler doesn't help.

    - A centred headline over a row of three equal cards, each with an icon in a tinted square.
    - The same section shape repeated down the whole page.
    - Cards inside cards, or a box around everything.
    - A row of big numbers where one sentence or one comparison would say more.
    - A pill above the headline that says "New" or "Introducing".
    - Text filled with a gradient. <!-- check: /bg-clip-text|background-clip:\\s*text/ -->
    - Blurred blobs of colour and glows behind content. <!-- check: /\\bblur-[23]xl\\b|\\bblur-\\[\\d{2,}px\\]|filter:\\s*blur\\(\\d{2,}px/ -->
    - Small spaced-out capitals above headings. <!-- check: /\\buppercase\\b[^"'\`]*\\btracking-wid|\\btracking-wid[^"'\`]*\\buppercase\\b|text-transform:\\s*uppercase/ -->
    - A coloured stripe down one side of a card. <!-- check: /\\bborder-l-[248]\\b|border-left:\\s*[2-9]px/ -->
    - Emoji as icons. <!-- check: /\\p{Emoji_Presentation}/u -->
    - Long dashes between parts of a sentence. Use a full stop or a comma. <!-- check: /[\\w,.)] ?\u2014 ?\\w/ -->
    - Empty words like "seamless", "supercharge" or "next-level". <!-- check: /\\b(seamless(ly)?|supercharge[ds]?|next-level|cutting-edge|game-chang(er|ing)|unlock the (power|potential))\\b/i -->
    - A page that explains how it was made, or repeats its summary at the end.
    `),
    },
  },
  {
    ...own,
    kind: "skill",
    name: "design-review",
    title: "Design review",
    description: "Checks a page against the company's style and fixes what is off.",
    tags: ["review", "quality"],
    data: {
      when: "Someone asks to review, polish or improve how a page looks, or a page has just been built.",
      content: text(`
    # Design review

    1. Call start_building to load the style and the house rules.
    2. Look at the page itself, at 1440 and at 390 pixels wide. If you can take screenshots, do. Code alone hides most problems.
    3. Run check_code on every file you will touch.
    4. Ask these in order, and write down what fails:
       - **First look:** in three seconds, is it clear what this page is and what to do next?
       - **Order:** do size and weight follow importance? Squint: what stands out first should matter most.
       - **Space:** are related things close together and separate things apart? Are edges aligned?
       - **Consistency:** is the same thing drawn the same way everywhere? Is anything handmade that the library already has?
       - **Words:** can any sentence be cut? Do buttons say what happens?
       - **States:** hover, focus, loading, empty, error, very long text, no picture.
       - **Phone:** does anything overflow, shrink too far or become hard to tap?
    5. Fix the few things that change the page most before the small ones. Prefer removing to adding.
    6. Look at it again, then say what you changed and what you left.
    `),
    },
  },
  {
    ...own,
    kind: "skill",
    name: "make-it-ours",
    title: "Make it ours",
    description: "Turns a component from another site into one that belongs in this library.",
    tags: ["components", "adapt"],
    data: {
      when: "A component was just added from another site, or one in the library doesn't match the style.",
      content: text(`
    # Make it ours

    1. Get the component with get_item and the style with start_building.
    2. Change its colours to the style's colours. add_component and check_code list the ones that don't exist here.
    3. Use the style's corners, shadows and fonts. Remove decoration the style wouldn't have, like extra gradients and glows.
    4. If it draws its own button, input or card and the library has one, use the library's.
    5. Turn fixed words, pictures and lists into props. Keep the props few and plainly named.
    6. Check the keyboard, the focus ring, less motion and a 360 pixel width.
    7. Write an example with believable content for this company.
    8. Run check_code, then save it with save_component under the same name. The version before stays in its history.

    Keep the note about where it came from and its licence. Changing the code doesn't change who owns it.
    `),
    },
  },
  {
    ...own,
    kind: "skill",
    name: "interface-writing",
    title: "Interface writing",
    description: "Words for buttons, errors, empty states and headings.",
    tags: ["copy", "words"],
    data: {
      when: "Writing or improving any text that people see on a page or in an app.",
      content: text(`
    # Interface writing

    - Say what it does, in the words the reader would use. Short sentences.
    - **Headings** say the benefit or the fact, not the category: "Get paid in two days", not "Payments".
    - **Buttons** start with a verb and say what happens: "Send invoice", not "Submit". The next screen or message uses the same verb: "Invoice sent".
    - **Errors** say what happened and what to do: "That card was declined. Try another one." Don't blame and don't apologise twice.
    - **Empty states** say what will be here and offer the first step.
    - **Confirmations** name the thing: "Delete 3 contacts?", with "Delete contacts" and "Keep them".
    - Use sentence case. Skip "please", "simply", "just" and exclamation marks.
    - Write numbers as figures, dates the way the reader's country does, and times with their time zone when people are far apart.
    `),
    },
  },
  {
    ...own,
    kind: "skill",
    name: "test-our-style",
    title: "Test our style",
    description: "Builds the same page with and without the library, to see what it changes and what is still missing.",
    tags: ["test", "quality", "rules"],
    data: {
      when: "Someone asks whether the library works, or wants to check that a change to the style or rules helped.",
      content: text(`
    # Test our style

    Each test makes two pages, so it uses about as much of the person's plan as two normal pages. Say that and ask before you start. Begin with one brief.

    1. Pick a brief from the briefs folder, or write one from a real page the company makes often. Keep its text and numbers the same from now on. A brief that changes can't be compared.
    2. Write down three to five things that must be true of a good result, before you see one.
    3. Make the page twice with the same model, each in a fresh session or subagent that knows nothing of the other. The first gets only the brief. The second gets the brief and the library, or design.md. To test a change, give the first one the version before the change instead.
    4. Keep the first result of each. Don't retry the ones you don't like.
    5. Run "node library.mjs check" on both files, and take screenshots at 1440 and 390 pixels wide.
    6. Show the person both without saying which is which, in random order, with your list from step 2. Ask which is better and what they would still correct.
    7. Then say which was which, and both counts from step 5. The checks only find what somebody already wrote down, so a low count doesn't prove a good page.
    8. Turn each correction that would hold for other pages into a rule with save_rule. Make the page once more to see that it helped.

    One pair shows large problems. To claim that something works reliably, make several pairs and say how many went each way.
    `),
      files: [
        {
          path: "briefs/renewal-proposal.md",
          content: text(`
    Make a one-page renewal proposal for the operations lead at Harbour Foods, who decides next week whether to renew.

    - Current plan: Team, 40 seats, $18 a seat each month, ends 30 September.
    - Used in the last 90 days: 31 of 40 seats. Orders handled: 12,480, up from 9,900 the 90 days before.
    - Option A: renew as it is, $8,640 a year.
    - Option B: 32 seats, $20 a seat each month, $7,680 a year.
    - Option C: 40 seats for two years at $16, $7,680 a year.
    - Support answered in 3 hours on average. Two outages, 47 minutes in total.
    - Not known: how many people they will hire next year.
    `),
        },
        {
          path: "briefs/usage-report.md",
          content: text(`
    Make a usage report for June, for a team that wants to know why their costs went up.

    | Week | Requests | Errors | Cost |
    | --- | --- | --- | --- |
    | 1 June | 1.20 million | 0.4% | $310 |
    | 8 June | 1.24 million | 0.4% | $322 |
    | 15 June | 2.90 million | 3.1% | $745 |
    | 22 June | 1.31 million | 0.5% | $339 |

    On 15 June a new version asked for the same data again after every error. It was fixed on 18 June. The budget is $1,500 a month.
    `),
        },
        {
          path: "briefs/pricing-page.md",
          content: text(`
    Make a pricing page for a tool that sends invoices, for people who run a business alone.

    - Free: 5 invoices a month, one currency.
    - Solo, $9 a month: unlimited invoices, reminders, 30 currencies.
    - Studio, $24 a month: everything in Solo, 3 people, your own domain.
    - Paying by the year costs ten months. Cancel any time. No card needed to start.
    - Most people choose Solo.
    `),
        },
      ],
    },
  },
];
