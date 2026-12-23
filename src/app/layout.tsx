import type { Metadata } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-sora",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Prop Firm Expense vs. Withdrawal Tracker | PropFirmsCheap",
  description:
    "Free member tracker for prop firm traders. Log expenses and withdrawals, view live Net P&L by firm, and download your net sheet anytime.",
  icons: { icon: "/pfc-logo.png" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sora.variable} ${inter.variable}`}>
      <head>
        <meta property="og:title" content="PropFirmsCheap Net P&L Tracker" />
        <meta property="og:image" content="/og.jpg" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body>
        <div className="bg-fx" aria-hidden="true">
          <div className="orb a" />
          <div className="orb b" />
          <div className="orb c" />
        </div>
        {children}
      </body>
    </html>
  );
}
