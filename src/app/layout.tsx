import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppStateProvider } from "@/context/useAppState";
import { ExtendedProvider } from "@/lib/extended/ExtendedContext";
import ReferralCapture from "@/lib/referral/ReferralCapture";
import { UnifiedBalanceProvider } from "@/lib/circle-unified-balance-kit";

export const metadata: Metadata = {
  title: "Arc Terminal | Modern Perpetual DEX",
  description: "Trade perpetuals with up to 50x leverage, swap, bridge and earn with USDC on Arc.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full bg-white dark:bg-[#030304]">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Outfit:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col antialiased bg-white dark:bg-[#030304] text-slate-900 dark:text-[#f4f4f7] selection:bg-[#8b5cf6]/30">
        <UnifiedBalanceProvider>
          <AppStateProvider><ExtendedProvider>{children}<ReferralCapture /></ExtendedProvider></AppStateProvider>
        </UnifiedBalanceProvider>
      </body>
    </html>
  );
}
