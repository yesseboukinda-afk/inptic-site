
import "./globals.css";
import { ReactNode } from "react";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ChatBotLoader from "@/components/ChatBotLoader";
import BackToTop from "@/components/BackToTop";
import I18nProvider from "@/components/I18nProvider";
import PWARegister from "@/components/PWARegister";
import { PWAInstallProvider } from "@/components/PWAInstallProvider";
import CookieConsent from "@/components/CookieConsent";
import PageVisibilityControl from "@/components/PageVisibilityControl";
import PWAStartupLoader from "@/components/PWAStartupLoader";
import AuthInactivityGuard from "@/components/AuthInactivityGuard";

export const metadata = {
  title:
    "Institut National de la Poste, des Technologies de l'Information et de la Communication",

  description:
    "Portail numérique de l'INPTIC",

  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <PWAInstallProvider>
          <I18nProvider>
            <PWARegister />
            <PWAStartupLoader />
            <AuthInactivityGuard />

            <Header />
            <PageVisibilityControl />

            {children}

            <Footer />

            <BackToTop />

            <ChatBotLoader />

            <CookieConsent />
          </I18nProvider>
        </PWAInstallProvider>
      </body>
    </html>
  );
}