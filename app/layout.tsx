import type { Metadata } from "next";
import "./globals.css";
import Providers from "@/components/Providers";

export const metadata: Metadata = {
  title: "PegLens: how much can you buy within your premium limit?",
  description: "Size a tokenized stock buy on Solana against your premium limit, with verified Jupiter quotes and CoinGecko RWA references.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
