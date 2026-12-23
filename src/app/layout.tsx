import type { Metadata } from "next";
import { Onest } from "next/font/google";
import { TelegramMiniApp } from "@/components/telegram-mini-app";
import "./globals.css";

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Relay",
  description: "Video review for your team",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${onest.variable}`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col font-sans" suppressHydrationWarning>
        <TelegramMiniApp />
        {children}
      </body>
    </html>
  );
}
