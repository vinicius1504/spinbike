import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { BikeProvider } from "@/components/BikeProvider";
import { SpotifyProvider } from "@/components/SpotifyProvider";
import { PipProvider } from "@/components/usePip";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "SpinBike",
  description: "Painel da bike de spinning na TV, lendo os dados por Bluetooth.",
};

export const viewport: Viewport = {
  themeColor: "#0b0d10",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${barlow.variable}`}>
      <body>
        <BikeProvider>
          <SpotifyProvider>
            <PipProvider>{children}</PipProvider>
          </SpotifyProvider>
        </BikeProvider>
      </body>
    </html>
  );
}
