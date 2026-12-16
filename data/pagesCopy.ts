// data/pagesCopy.ts
// Copy for the About, Courses and Contact pages (SCP-162). Kept here so it can be edited without touching layout.

// The tiles of each learning path (ids match homePaths in data/homePage.ts). For a path with no course yet these are planned topics.
export const pathSteps: Record<string, string[]> = {
  programming: ["Python basics", "Logic and loops", "Working with data", "Functions and files", "OOP and projects"],
  git: ["Why Git exists", "Core workflow", "Branches", "GitHub", "Team workflow"],
  "qa-automation": ["Testing basics", "Selenium", "Playwright", "API testing"],
  devops: ["CI/CD", "Containers", "The cloud"],
  data: ["SQL", "Pipelines", "Warehouses"],
  ai: ["An idea", "A prototype", "A working app"],
  certifications: ["Pick an exam", "Prepare step by step", "Practise"],
};

export const aboutCopy = {
  headlineLead: "I was a beginner three times.",
  headlineHighlight: "I built this so your first time is easier.",
  intro: "I'm Shivam. I lead QA and automation work during the day, and I teach people who have been told, or have told themselves, that tech isn't for them.",
  letterTitle: "Why this platform exists",
  letter: [
    "I meet a lot of people who are sure they can't code. When we sit down together it is almost never true. They were handed definitions before they had ever seen the thing work, and when it didn't make sense they decided the problem was them.",
    "Theory alone does that to people. You can know what a loop is and still freeze in front of an empty file, because nobody showed you how to write one, why it is there, or when you would reach for it at work.",
    "So I teach in that order: what it is, how to do it, why it works, when to use it. You write the code yourself, you get it wrong, you ask, and you try again. That is the whole idea behind this place.",
  ],
  letterQuote: "I want someone who sits on the last bench thinking “I can't understand this” to one day explain it to somebody else.",
  chapters: [
    { tag: "Age 17", title: "The Dojo", text: "Selected to represent at the Asian and World Karate Championships. The mats taught me that excellence is mostly showing up every single day.", forYou: "We practise a little, often. You don't need a free weekend to make progress." },
    { tag: "Berklee & ABRSM", title: "The Symphony", text: "I traded the mats for a piano. The ABRSM syllabus and music production at Berklee taught me to break a complex piece into simple, repeatable patterns.", forYou: "Big topics come to you in small patterns, one at a time, until the whole thing is familiar." },
    { tag: "7+ years in tech", title: "The Code", text: "Today I lead QA teams and design automation frameworks with Python, Pytest and agentic AI.", forYou: "You learn it the way it is used at work, including the errors and how to get out of them." },
  ],
  promises: [
    { kept: true, text: "No question is too basic." },
    { kept: true, text: "You will write code yourself, from the first week." },
    { kept: true, text: "I'll explain why and when, along with how." },
    { kept: false, text: "I won't promise you a job in 30 days." },
  ],
};

export const contactCopy = {
  faq: [
    { q: "I'm from a non-tech background. Can I do this?", a: "Yes. The beginner courses start from the very first step and assume no background. If you want to feel it before deciding, the free labs run in your browser." },
    { q: "I paid but can't see my course", a: "Check that you are signed in with the same email you used when you paid. If it still isn't on your dashboard, message me with that email and I'll sort it out." },
    { q: "Can I get a refund?", a: "The refund policy explains when a refund is possible. If you're unsure whether it applies to you, choose “Payment or refund” in the form and ask." },
    { q: "Do I get a certificate?", a: "Yes, when you complete the course requirements, which are listed on the course page." },
  ],
};
