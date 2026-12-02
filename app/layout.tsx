import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import "./gadget-home.css";
import "./store-footer.css";
import "./store-theme.css";
import { BrandingProvider } from "./store-branding";
import { Providers } from "./providers";
import FacebookPixel from "./fb-pixel";
import { FB_PIXEL_ID } from "../lib/fpixel";

export const metadata: Metadata = {
  title: "Orbix — Gadgets for what’s next",
  description:
    "Shop smartphones, laptops, audio, wearables and everyday gadgets at Orbix.",
  verification: {
    google: "xEvYUQHK72hlY_e9u08Gg4fPhs2V1N8U7s2zKae_Gyo",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        {/* Meta Pixel Code — plain inline <script> in <head>, exactly as
            Meta's manual install instructs, so fbq is defined and PageView
            fires at HTML parse time. (The previous next/script
            afterInteractive version was only injected after hydration and
            in practice never executed on this site, so Meta received no
            events.) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${FB_PIXEL_ID}');
            fbq('track', 'PageView');
          `,
          }}
        />
        {/* End Meta Pixel Code */}
      </head>
      <body className="min-h-full flex flex-col">
        <noscript>
          <img
            height="1"
            width="1"
            style={{ display: "none" }}
            src={`https://www.facebook.com/tr?id=${FB_PIXEL_ID}&ev=PageView&noscript=1`}
            alt=""
          />
        </noscript>
        {/* End Meta Pixel Code */}
        <Suspense fallback={null}>
          <FacebookPixel />
        </Suspense>
        <Providers><BrandingProvider>{children}</BrandingProvider></Providers>
      </body>
    </html>
  );
}
