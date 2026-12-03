import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Doto } from "next/font/google";
import "./globals.css";
import Providers from "./providers";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const doto = Doto({ variable: "--font-doto", subsets: ["latin"], weight: ["700", "800", "900"] });

export const metadata: Metadata = {
  title: "Haircut: what your Solana wallet is really worth",
  description:
    "Your wallet shows last price × balance. Haircut shows what you could actually sell for, flags fake, dead and junk tokens, and cleans them up for SOL back.",
};

export const viewport: Viewport = { themeColor: "#07060b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${doto.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans" suppressHydrationWarning>
        <div className="glow-bg" aria-hidden />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
