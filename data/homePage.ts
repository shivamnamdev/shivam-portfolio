// data/homePage.ts
// Copy for the redesigned home page (preview at /preview/home, admin only, SCP-136). Draft wording, kept here so it can be edited without touching layout.
// Every number below is already published on the site (InstructorStory); add new ones only when they can be backed up.

export const homeHero = {
  eyebrow: "Live cohorts · Python · Git · Test automation",
  headlineLead: "Learn to code the way you'll use it",
  headlineHighlight: "at work.",
  subline:
    "Small live cohorts where you write the code yourself, in labs that run in your browser, with your doubts answered as you go.",
  primaryCta: "See open cohorts",
  secondaryCta: "Watch the intro",
  // Always shown beside the main button; other public specs (mobile, keyboard, discovery) open /courses through this link.
  secondaryLink: "Explore courses",
  // Paste a YouTube link (watch?v=, youtu.be/, /shorts/) to show the play button on the photo. Empty = no button.
  videoUrl: "",
  nameTag: { name: "Shivam Namdev", role: "QA & Automation Lead · Your instructor" },
};

// The proof strip under the hero. Same figures as the instructor section, which the site already shows.
export const homeProof = [
  { value: "50+", label: "students mentored" },
  { value: "7+ yrs", label: "in tech" },
  { value: "3", label: "industry certifications" },
  { value: "Live", label: "classes, recorded for you" },
];

// "Sound familiar?": each row is a pain and what the cohort does about it.
export const homeBeforeAfter = [
  { before: "You finished the playlists and still can't write a program alone.", after: "You write the code yourself in every live class." },
  { before: "Every tutorial works on screen and breaks on your laptop.", after: "Labs run in your browser. Nothing to install." },
  { before: "Nobody checks your code, so you never know if it's right.", after: "Assignments after each session, with solutions to compare." },
  { before: "Your doubts pile up with no one to ask.", after: "Doubt time in class and a cohort group between classes." },
];

// A real sequence (what a learner does each week), so the steps are numbered.
export const homeSteps = [
  { title: "Live class", text: "Learn the concept with the instructor and ask as it's taught." },
  { title: "Practise in the lab", text: "Write and run the code in your browser right after class." },
  { title: "Do the assignment", text: "Solve it on your own, then compare with the solution." },
  { title: "Clear your doubts", text: "Bring what's stuck to doubt time or the cohort group." },
  { title: "Earn the certificate", text: "Complete the requirements and get your certificate." },
];

export const homeFit = {
  forYou: [
    "You are starting to code, or restarting after failed attempts.",
    "You work in QA or testing and want to move into automation.",
    "You learn best with a schedule, a teacher and people alongside you.",
  ],
  notForYou: [
    "You want a certificate without doing the practice.",
    "You can't give a few hours each week to classes and assignments.",
  ],
};

// Condensed from InstructorStory (same facts, shorter).
export const homeInstructor = {
  headline: "Discipline, craft and code are one pattern. I teach it.",
  intro:
    "I lead QA and automation work, building test frameworks in Python and Pytest. Before code, two other disciplines taught me how to learn hard things.",
  chapters: [
    { tag: "Age 17", title: "The Dojo", text: "Represented at the Asian and World Karate Championships. Learned to show up every single day." },
    { tag: "Berklee & ABRSM", title: "The Symphony", text: "Studied piano and music production. Learned to turn complex pieces into simple, repeatable patterns." },
    { tag: "7+ years in tech", title: "The Code", text: "Now leading teams and designing automation frameworks with Python, Pytest and agentic AI." },
  ],
  quote: "I had to live that pattern three times to see it. My cohorts hand it to you from day one.",
};

export const homeFaq = [
  { q: "Do I need coding experience?", a: "No. Each course page lists who it is for and what you need. The beginner cohorts start from the very first program." },
  { q: "What is the difference between live and recorded?", a: "A live cohort meets on a schedule with the instructor and a group. A recorded course lets you start any time and learn at your own pace. Each card shows which one it is." },
  { q: "What if I miss a live class?", a: "Sessions are recorded and available on the learning portal, so you can catch up." },
  { q: "When are the classes?", a: "Each cohort's page shows its schedule and start date before you enroll." },
  { q: "Will I get a certificate?", a: "Yes, when you complete the course requirements, which are listed on the course page." },
  { q: "How do I pay, and what if it is not for me?", a: "Payment is online through Razorpay. The refund policy page explains when a refund is possible." },
];
