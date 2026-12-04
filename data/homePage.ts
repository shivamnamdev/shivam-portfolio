// data/homePage.ts
// Copy for the redesigned home page (preview at /preview/home, admin only). Draft wording, kept here so it can be edited without touching layout.
// No numbers are claimed here: the hero stat row stays out until the owner supplies real figures (docs/blast/task_plan.md, 2026-12-03).

export const homeHero = {
  headline: "Learn to code the way you'll use it at work.",
  subline:
    "Live cohorts in Python, Git and test automation, taught by Shivam Namdev. You practise every concept in labs that run in your browser, with your doubts answered as you go.",
  primaryCta: "See open cohorts",
  secondaryCta: "Browse all courses",
};

export const homePains = {
  oldWay: [
    "You finished the playlists but still can't write a program on your own.",
    "Every tutorial works on screen and breaks on your laptop.",
    "Nobody checks your code, so you never know if it's right.",
    "Your doubts pile up with no one to ask.",
  ],
  newWay: [
    "Live classes where you write the code yourself, step by step.",
    "Labs in the browser: nothing to install, run your code instantly.",
    "Assignments after each session, with solutions to check yourself.",
    "Doubt support during class and in the cohort group.",
  ],
};

// A real sequence (what a learner does each week), so the steps are numbered.
export const homeSteps = [
  { title: "Live class", text: "Learn the concept with the instructor and ask questions as it's taught." },
  { title: "Practise in the lab", text: "Write and run the code in your browser right after the class." },
  { title: "Do the assignment", text: "Solve problems on your own, then compare with the solution." },
  { title: "Clear your doubts", text: "Bring what's stuck to the live doubt time or the cohort group." },
  { title: "Earn the certificate", text: "Complete the requirements and get your certificate." },
];

export const homeFit = {
  forYou: [
    "You are starting to code, or restarting after failed attempts.",
    "You work in QA or testing and want to move into automation.",
    "You learn best with a schedule, a teacher and people learning alongside you.",
  ],
  notForYou: [
    "You want a certificate without doing the practice.",
    "You can't give a few hours each week to classes and assignments.",
  ],
};

export const homePlatform = [
  { title: "Labs in your browser", text: "Write and run Python with no installation. Each lab checks your code as you go.", icon: "code" },
  { title: "Git you can try safely", text: "Practise commits, branches and merges in a simulator before touching a real project.", icon: "git" },
  { title: "Recordings and certificate", text: "Rewatch every session on the portal and earn a certificate when you complete the course.", icon: "award" },
] as const;

export const homeFaq = [
  { q: "Do I need coding experience?", a: "No. Each course page lists who it is for and what you need. The beginner cohorts start from the very first program." },
  { q: "What is the difference between live and recorded?", a: "A live cohort meets on a schedule with the instructor and a group. A recorded course lets you start any time and learn at your own pace. Each card shows which one it is." },
  { q: "What if I miss a live class?", a: "Sessions are recorded and available on the learning portal, so you can catch up." },
  { q: "When are the classes?", a: "Each cohort's page shows its schedule and start date before you enroll." },
  { q: "Will I get a certificate?", a: "Yes, when you complete the course requirements, which are listed on the course page." },
  { q: "How do I pay, and what if it is not for me?", a: "Payment is online through Razorpay. The refund policy page explains when a refund is possible." },
];
