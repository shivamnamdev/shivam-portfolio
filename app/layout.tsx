import type { Metadata } from "next";
import { Poppins, Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";
import { ClerkProvider } from '@clerk/nextjs';
import "./globals.css";
import ScrollProgress from "@/components/ScrollProgress";
import TimeTracker from "@/components/TimeTracker";
import Spotlight from "@/components/Spotlight";
import { SITE_URL } from "@/lib/siteUrl";

const body = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-body" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" });
const mono = JetBrains_Mono({ subsets:["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Shivam Academy | Empowering Tech Mastery",
  description: "Helping IT and Non-IT professionals achieve Tech Mastery. Master Python, DevOps, Linux, Cloud, and Automation through real-world engineering.",
  metadataBase: new URL(SITE_URL), 
  openGraph: {
    title: "Shivam Academy | Tech Mastery for IT & Non-IT Professionals",
    description: "From beginner to expert. Master Python, DevOps, and Cloud architecture through interactive live cohorts and real-world projects.",
    url: SITE_URL,
    siteName: "Shivam Namdev",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Tech Mastery by Shivam Namdev" }],
    locale: "en_IN",
    type: "website",
  },
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png' },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Shivam Academy | Empowering Tech Mastery",
    description: "Master Python, DevOps, Linux, Cloud, and Automation through real-world engineering.",
    images:["/og-image.jpg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider afterSignOutUrl="/">
      <html lang="en" className={`scroll-smooth ${body.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
        {/* Charcoal page with the textured background (SCP-170). The texture is fixed behind the content; the spotlight follows a mouse pointer only. */}
        <body className="font-sans relative antialiased bg-black text-white min-h-screen flex flex-col" suppressHydrationWarning>
          <div aria-hidden className="site-texture" />
          <Spotlight />

          <ScrollProgress />
          <TimeTracker /> {/* 🚨 ADD THE INVISIBLE TRACKER HERE */}
          {children}
        </body>
      </html>
    </ClerkProvider>
  );
}