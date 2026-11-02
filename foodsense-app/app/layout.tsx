import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@swiperkit/ui/styles.css";
import "../theme.css";
import "../art/layout.css";
import "@swiperkit/ui/haunted.css";
import "../slots/slots.css";
import config from "../swiper.config";

export const metadata: Metadata = {
  title: config.app.name,
  description: config.app.instruction,
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
