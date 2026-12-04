// data/homePage.ts
// Copy for the home page (SCP-136, reworked for the platform vision in SCP-138). Kept here so it can be edited without touching layout.
// Every number below is already published on the site (InstructorStory); add new ones only when they can be backed up.
// Promises about doubt sessions (how often, where, who can join) stay out until the owner confirms them.

export const homeHero = {
  eyebrow: "Programming · QA automation · DevOps · Data · AI",
  headlineLead: "You're not bad at tech. You were taught the theory and",
  headlineHighlight: "never the practice.",
  subline:
    "Recorded lessons you can replay, labs that run in your browser and live doubt sessions with the instructor. Go from “I don't get it” to knowing how, why and when to use it.",
  primaryCta: "Start learning",
  secondaryCta: "Watch the intro",
  // Always shown beside the main button; other public specs (mobile, keyboard, discovery) open /courses through this link.
  secondaryLink: "Explore courses",
  // Paste a YouTube link (watch?v=, youtu.be/, /shorts/) to show the play button on the photo. Empty = no button.
  videoUrl: "",
  nameTag: { name: "Shivam Namdev", role: "QA & Automation Lead · Your instructor" },
};

// The proof strip under the hero. The figures are the ones the instructor section already shows.
export const homeProof = [
  { value: "50+", label: "students mentored" },
  { value: "7+ yrs", label: "in tech" },
  { value: "Recorded", label: "lessons, replay any time" },
  { value: "Live", label: "doubt sessions with the instructor" },
];

// The method, the same on every path: how the learner feels at each step, then what the course does about it.
export const homeJourney = [
  { word: "What", feel: "I've never done this.", text: "Start from zero, in plain language. No background assumed." },
  { word: "How", feel: "I can follow along.", text: "Recorded lessons and browser labs. Replay and retry as often as you need." },
  { word: "Why", feel: "I get what's happening.", text: "Assignments, solutions to compare, and live doubt sessions until it clicks." },
  { word: "When", feel: "I know what to use at work.", text: "Real work scenarios, so you can pick the right tool on the job." },
];

// The fears a beginner brings, each with what the course does about it.
export const homeFears = [
  { fear: "I'm not a tech person.", answer: "Nobody starts as one. You begin from zero, in plain language." },
  { fear: "I forget it all after the tutorial.", answer: "Replay any lesson, then practise it in the lab right away." },
  { fear: "I know the theory but freeze when asked to build.", answer: "Every lesson ends with you writing it yourself." },
  { fear: "Everyone else seems ahead of me.", answer: "Bring every doubt to the live session. No question is too basic." },
];

// Learning paths. "available" only when the catalog has a course on that path today; "next" paths collect interest on WhatsApp.
// The owner will send the detailed list; change the status here when a path's first course opens.
export type HomePath = { id: string; title: string; topics: string; status: "available" | "next" };
export const homePaths: HomePath[] = [
  { id: "programming", title: "Programming", topics: "Python today · JavaScript and TypeScript next", status: "available" },
  { id: "git", title: "Git and tools", topics: "Version control for every role", status: "available" },
  { id: "qa-automation", title: "QA and automation", topics: "Selenium · Playwright · API testing", status: "next" },
  { id: "devops", title: "DevOps", topics: "CI/CD, containers and the cloud", status: "next" },
  { id: "data", title: "Data engineering", topics: "SQL, pipelines and warehouses", status: "next" },
  { id: "ai", title: "Build AI products", topics: "From an idea to a working app", status: "next" },
  { id: "certifications", title: "Certifications", topics: "Exam preparation, step by step", status: "next" },
];

// The steps of every course, in order, so they are numbered.
export const homeSteps = [
  { title: "Watch the lesson", text: "At your own pace. Pause and replay any part." },
  { title: "Practise in the lab", text: "Write and run the code in your browser. Nothing to install." },
  { title: "Do the assignment", text: "Solve it on your own, then compare with the solution." },
  { title: "Bring your doubts", text: "Ask the instructor in a live doubt session." },
  { title: "Earn the certificate", text: "Complete the requirements and get your certificate." },
];

export const homeFit = {
  forYou: [
    "You think you're \"not a tech person\" and want to find out.",
    "You're moving into tech, or into a new role inside it.",
    "You've started before and given up, and want to finish this time.",
  ],
  notForYou: [
    "You want a certificate without doing the practice.",
    "You can't give a few hours each week to lessons and assignments.",
  ],
};

// Condensed from InstructorStory (same facts, shorter).
export const homeInstructor = {
  headline: "I learned hard things from zero, three times.",
  intro:
    "I lead QA and automation work, building test frameworks in Python and Pytest. Before code, two other disciplines taught me how a beginner becomes good.",
  chapters: [
    { tag: "Age 17", title: "The Dojo", text: "Represented at the Asian and World Karate Championships. Learned to show up every single day." },
    { tag: "Berklee & ABRSM", title: "The Symphony", text: "Studied piano and music production. Learned to turn complex pieces into simple, repeatable patterns." },
    { tag: "7+ years in tech", title: "The Code", text: "Now leading teams and designing automation frameworks with Python, Pytest and agentic AI." },
  ],
  quote: "Nobody is born good at this. I'll hand you the pattern I had to find on my own.",
};

export const homeFaq = [
  { q: "I'm from a non-tech background. Can I do this?", a: "Yes. The beginner courses start from the very first step and assume no background. Each course page lists who it is for and what you need." },
  { q: "How do recorded courses and live doubt sessions work together?", a: "You learn from recorded lessons at your own pace and practise in the labs. When you're stuck, you bring your questions to a live doubt session with the instructor." },
  { q: "Can I start today?", a: "Yes, for any recorded course that is open: enroll and start straight away. Live cohorts open on announced dates." },
  { q: "Will there be live cohorts?", a: "Yes, from time to time. Their dates are tentative until announced; ask on WhatsApp to hear when one is fixed." },
  { q: "Will I get a certificate?", a: "Yes, when you complete the course requirements, which are listed on the course page." },
  { q: "How do I pay, and what if it is not for me?", a: "Payment is online through Razorpay. The refund policy page explains when a refund is possible." },
];
