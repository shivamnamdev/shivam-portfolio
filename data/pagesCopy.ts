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

// The instructor's story itself is in components/InstructorStory.tsx, in the owner's words and design.
export const aboutCopy = {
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
