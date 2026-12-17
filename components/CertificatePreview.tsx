// Sample of the completion certificate generated in /learning/[slug] (lib/certificate.ts). Static, so a server component.
export default function CertificatePreview({ courseTitle }: { courseTitle: string }) {
  // Certificates never show the batch number, e.g. "Python Live Session (Batch 1)" -> "Python Live Session"
  const cleanTitle = courseTitle.replace(/\s*\(Batch\s*\d+\)/i, '').trim();

  return (
    <section className="w-full max-w-4xl mx-auto text-center">
      <h2 className="text-2xl md:text-[32px] font-display font-black text-white mb-4">Earn Your Certificate</h2>
      <p className="text-stone-400 mb-10">Complete every lesson and assignment to unlock your personalised certificate.</p>

      <div className="relative w-full aspect-[1.414] rounded-md overflow-hidden flex bg-[#fdfbf6] text-left border border-white/10 select-none" aria-label="Sample certificate">
        <span className="absolute top-3 right-3 z-10 text-[10px] font-black uppercase tracking-widest bg-black/80 text-stone-300 px-3 py-1 rounded-full">Sample</span>
        <div className="w-1/4 shrink-0 bg-[#0e0d0c] border-r-4 border-amber-500 flex flex-col items-center py-[6%]">
          <p className="text-white font-bold text-[10px] md:text-lg">SHIVAM.</p>
          <p className="hidden sm:block text-amber-500 text-[6px] md:text-[9px] mt-1">LEARN BY DOING</p>
          <div className="mt-auto mb-auto w-3/5 aspect-square rounded-full border-2 border-amber-500 flex items-center justify-center text-amber-500 text-lg md:text-4xl" aria-hidden>✓</div>
        </div>
        <div className="flex-1 min-w-0 m-[3%] border border-amber-600/60 p-[5%] flex flex-col">
          <p className="text-amber-600 font-bold text-[7px] md:text-[11px] tracking-wide">CERTIFICATE OF COMPLETION</p>
          <p className="text-stone-500 text-[8px] md:text-sm mt-[7%]">This certifies that</p>
          <p className="font-serif italic font-bold text-stone-900 text-xl md:text-5xl mt-[2%] pb-[3%] border-b border-stone-300">Your Name</p>
          <p className="text-stone-500 text-[8px] md:text-sm mt-[5%]">has successfully completed</p>
          <p className="text-stone-900 font-bold text-xs md:text-2xl mt-[1.5%]">{cleanTitle}</p>
          <div className="flex justify-between items-end mt-auto">
            <p className="text-[7px] md:text-[11px] text-stone-500">Issued on completion<br />with a certificate ID</p>
            <div className="text-center">
              <p className="font-serif italic text-stone-900 text-xs md:text-2xl border-b border-stone-800 px-2 md:px-6 pb-1">Shivam Namdev</p>
              <p className="text-[6px] md:text-[10px] text-stone-500 mt-1">Instructor</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
