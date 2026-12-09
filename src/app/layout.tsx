import type { Metadata } from "next";
import { Bebas_Neue, Fredoka, Montserrat } from "next/font/google";
import "./globals.css";

const bebas = Bebas_Neue({
  variable: "--font-bebas",
  weight: "400",
  subsets: ["latin"],
});

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

// Letra arredondada, como o "SOLIDÁRIO" do logo do Natal Solidário 2026.
const fredoka = Fredoka({
  variable: "--font-fredoka",
  weight: "700",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Doações para a Ceia de Natal 2026 | Missão Angelim",
  description:
    "Vamos fazer uma linda ceia de Natal para as famílias de Lagoa do Piauí! Escolha os itens que deseja doar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${bebas.variable} ${montserrat.variable} ${fredoka.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
