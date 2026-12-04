// lib/homeLinks.ts
// The "Tell me when it opens" buttons on the home page (SCP-138) open WhatsApp with a ready message; nothing is stored.
// Pure, unit-tested in tests/unit/home-links.spec.ts.

// wa.me wants the number as digits only (country code included, no "+", spaces or dashes). No usable number gives null,
// so the page can hide the button instead of linking to a broken chat.
export function whatsappLink(number: string | null | undefined, message: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "");
  if (digits.length < 8) return null;
  const text = message.trim();
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}
