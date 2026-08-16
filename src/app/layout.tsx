import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ContractGuard – AI Contract Risk Tagger",
  description: "Identify risky clauses in legal contracts and get AI-powered safer alternatives. Protected by Algorand x402 micropayments.",
  keywords: "contract analysis, legal AI, risk assessment, Algorand, blockchain, x402",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
