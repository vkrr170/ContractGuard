import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ContractGuard – AI Contract Risk Assessment & Decision Support",
  description:
    "Understand contracts, assess role-specific risks, detect missing protections, negotiate redlines, compare revisions, evaluate tenders, and track obligations. Powered by Gemini and Algorand x402.",
  keywords:
    "contract analysis, contract decision support, tender eligibility, legal AI, risk assessment, Algorand, x402",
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
