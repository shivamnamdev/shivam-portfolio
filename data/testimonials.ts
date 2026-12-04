// data/testimonials.ts

// headline (the result the learner got), startedAs (where they began, in their own words) and batch are optional;
// the home page shows them when present. Real learners only.
export type Testimonial = { name: string; role: string; text: string; headline?: string; startedAs?: string; batch?: string };

export const testimonials: Testimonial[] = [
  {
    name: "Dharavi Tyagi",
    role: "Computer Science Student",
    text: "The way questions are asked during class makes you actually think, not just listen."
  },
  {
    name: "Mahak Chouhan",
    role: "Cybersecurity Student",
    startedAs: "Completely new to coding",
    text: "I was completely new to coding, but the instant doubt support made learning easy and stress-free."
  },
  {
    name: "Ekta Tonk",
    role: "Content Creator",
    text: "The repeated doubt support ensured I truly understood every concept. Perfect for beginners starting from scratch."
  }
];