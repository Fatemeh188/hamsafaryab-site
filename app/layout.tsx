import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { getCurrentRole } from "../server/current-role";
import { SiteHeader } from "../components/layout/SiteHeader";
import { SiteFooter } from "../components/layout/SiteFooter";
import { BottomNav } from "../components/layout/BottomNav";
import { ToastProvider } from "../components/ui/Toast";
import { getCurrentUser, getUnreadCount } from "../server/current-user";
import { ServiceWorkerRegister } from "../components/pwa/ServiceWorkerRegister";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-vazirmatn",
});

export const metadata: Metadata = {
  title: { default: "همسفریاب — سفر مشترک دانشجویی", template: "%s | همسفریاب" },
  description: "مسیر مشترکت را پیدا کن، هزینه سفر را تقسیم کن و با همسفران دانشجو با خیال راحت سفر کن.",
  applicationName: "همسفریاب",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "همسفریاب", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0d2b6e",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const stored = (await cookies()).get("hs_theme")?.value;
  const theme = stored === "dark" || stored === "light" ? stored : "system";
  const me = await getCurrentUser();
  const role = await getCurrentRole();
  const unread = me ? await getUnreadCount() : 0;
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable} data-theme={theme === "system" ? undefined : theme} suppressHydrationWarning>
      <body>
        <ToastProvider>
          <a href="#main" className="skip-link">
            پرش به محتوای اصلی
          </a>
          <SiteHeader user={me ? { displayName: me.displayName } : null} unread={unread} theme={theme} role={role} />
          <main id="main">{children}</main>
          <SiteFooter />
          <BottomNav role={role} signedIn={me !== null} />
          <ServiceWorkerRegister />
        </ToastProvider>
      </body>
    </html>
  );
}
