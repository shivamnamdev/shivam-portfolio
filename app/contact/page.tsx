import Link from "next/link";
import { Briefcase, MessageCircle, Plus, Users } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Reveal, { SectionHeading } from "@/components/home/Reveal";
import ContactForm from "@/components/contact/ContactForm";
import { getSupport } from "@/lib/catalog/catalog";
import { whatsappLink } from "@/lib/homeLinks";
import { contactCopy } from "@/data/pagesCopy";

// SCP-162: WhatsApp first for people who won't fill in a form, the form beside it, common questions below.
export default async function ContactPage() {
  const { whatsappNumber } = await getSupport();
  const chat = whatsappLink(whatsappNumber, "Hi Shivam, I have a question.");
  return (
    <div className="relative min-h-screen flex flex-col bg-black overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern z-0 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Navbar />

      <main className="flex-grow flex flex-col max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-8 w-full relative z-10">
        <Reveal className="mb-12">
          <p className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-4">Contact</p>
          <h1 className="font-display font-bold tracking-tight text-white text-[28px] md:text-[40px] leading-[1.12] max-w-4xl [text-wrap:balance]">
            Ask me anything. <span className="text-amber-400">There are no silly questions.</span>
          </h1>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-6 items-start">
          <div className="flex flex-col gap-4">
            {chat && (
              <Reveal>
                <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 to-transparent p-7">
                  <MessageCircle size={28} className="text-emerald-400 mb-4" aria-hidden />
                  <h2 className="text-2xl font-bold text-white mb-2">WhatsApp</h2>
                  <p className="text-stone-300 mb-6">The quickest way, for a short question.</p>
                  <a href={chat} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 font-bold text-black hover:bg-emerald-400 transition-colors">Message me</a>
                </div>
              </Reveal>
            )}
            <Reveal delay={0.08}>
              <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7">
                <Briefcase size={26} className="text-sky-400 mb-4" aria-hidden />
                <h2 className="text-xl font-bold text-white mb-2">LinkedIn</h2>
                <p className="text-stone-400 mb-5">For work and collaboration.</p>
                <a href="https://linkedin.com/in/shivam-namdev" target="_blank" rel="noopener noreferrer" className="font-bold text-white underline underline-offset-4 decoration-sky-500 hover:text-sky-300">Connect with me</a>
              </div>
            </Reveal>
            <Reveal delay={0.16}>
              <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7">
                <Users size={26} className="text-amber-400 mb-4" aria-hidden />
                <h2 className="text-xl font-bold text-white mb-2">Company or college training</h2>
                <p className="text-stone-400">Choose “Training for a team” in the form and tell me who it is for.</p>
              </div>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 md:p-10">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-white mb-7">Or write to me</h2>
              <ContactForm />
            </div>
          </Reveal>
        </div>

        <section className="pt-28" aria-labelledby="answered">
          <SectionHeading eyebrow="Common questions" id="answered" title="Maybe it's already answered." />
          <Reveal className="border-t border-white/10 max-w-3xl">
            {contactCopy.faq.map((f) => (
              <details key={f.q} className="group border-b border-white/10">
                <summary className="flex items-center justify-between gap-6 py-6 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-lg md:text-xl font-semibold text-white hover:text-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 rounded">
                  {f.q}
                  <Plus size={22} className="shrink-0 text-amber-500 transition-transform group-open:rotate-45" aria-hidden />
                </summary>
                <p className="pb-6 -mt-1 text-stone-400 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </Reveal>
          <p className="mt-6 text-stone-500">Read the full <Link href="/refund" className="text-stone-300 underline underline-offset-4 hover:text-amber-300">rules on refunds</Link>.</p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
