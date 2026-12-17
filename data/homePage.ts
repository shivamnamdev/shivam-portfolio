// data/homePage.ts
// Copy for the home page (SCP-136, product first since SCP-167). Kept here so it can be edited without touching layout.
// Every number below is already published on the site; add new ones only when they can be backed up.
// Promises about doubt sessions (how often, where, who can join) stay out until the owner confirms them.

// The main call to action, shared by the intro, the sections and the mobile bar.
export const homeCta = "Start learning";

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
  { title: "Watch", text: "Recorded lessons. Pause and replay any part." },
  { title: "Practise", text: "Write and run the code in your browser." },
  { title: "Ask", text: "Bring your doubts to a live session." },
  { title: "Finish", text: "Complete the course and get your certificate." },
];

export const homeFaq = [
  { q: "I'm from a non-tech background. Can I do this?", a: "Yes. The beginner courses start from the very first step and assume no background. Each course page lists who it is for and what you need." },
  { q: "How do recorded courses and live doubt sessions work together?", a: "You learn from recorded lessons at your own pace and practise in the labs. When you're stuck, you bring your questions to a live doubt session with the instructor." },
  { q: "Can I start today?", a: "Yes, for any recorded course that is open: enroll and start straight away. Live cohorts open on announced dates." },
  { q: "Will there be live cohorts?", a: "Yes, from time to time. Their dates are tentative until announced; ask on WhatsApp to hear when one is fixed." },
  { q: "Will I get a certificate?", a: "Yes, when you complete the course requirements, which are listed on the course page." },
  { q: "How do I pay, and what if it is not for me?", a: "Payment is online through Razorpay. The refund policy page explains when a refund is possible." },
];
