// components/ctaStyles.ts
// The look of the enroll buttons (SCP-30, chosen by the owner). Kept under components/ because Tailwind only scans app/ and components/, so class names
// written in lib/ would never be generated. Sizes and layout stay in each component; these are colour, shadow and press behaviour.

// Buttons that take payment (Buy Now in the price box, the popular plan): solid yellow with a soft glow.
export const CTA_BUY = "bg-amber-500 text-black ring-1 ring-amber-300/40 shadow-[0_10px_40px_-8px_rgba(245,200,15,0.5)] hover:bg-amber-400 hover:scale-[1.02]";

// Buttons that lead to the enroll section (hero, mobile sticky bar): solid yellow "raised key" that presses down.
export const CTA_ENROLL = "bg-amber-500 text-black shadow-[0_6px_0_#a98307] hover:bg-amber-400 active:translate-y-[4px] active:shadow-[0_2px_0_#a98307]";

// The small line of facts under Buy Now. Plain facts only: nothing here is a counter, a deadline or a number.
export const CTA_TRUST = ["Secure payment", "Certificate", "Recordings"] as const;
