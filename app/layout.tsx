import type { Metadata } from "next";
import { Bodoni_Moda, Great_Vibes, Montserrat, Roboto } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { PublicLanguageProvider } from "@/components/language-provider";
import { GuardarReferido } from "@/components/guardar-referido";
import "./globals.css";
import "./estilos/landing.css";
import "./estilos/acceso.css";
import { fuenteSistema, fuenteTitulos } from "@/src/lib/fuente-sistema";

const bodyFont = Roboto({ subsets: ["latin"], variable: "--font-body", weight: ["400", "500", "700", "900"] });
const displayFont = Montserrat({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700", "800", "900"] });
const scriptFont = Great_Vibes({ subsets: ["latin"], variable: "--font-script", weight: "400" });

/**
 * Serif de titulares.
 *
 * POR QUE SE AGREGA
 *   Las maquetas de la landing (hero y metodo) piden un serif de alto contraste
 *   para los titulares. El proyecto solo tenia Montserrat, que es una sans, asi
 *   que ese registro no se podia representar.
 *
 * POR QUE BODONI MODA Y NO PLAYFAIR DISPLAY
 *   Playfair es el serif por defecto de medio internet: da exactamente el mismo
 *   registro pero se reconoce al instante como "la fuente elegante gratis".
 *   Bodoni Moda es un didone de verdad -- el mismo linaje de los programas de
 *   ballet y los carteles de teatro-- con italica real y eje de peso variable.
 *
 *   Va emparejado con Montserrat por CONTRASTE (didone + geometrica), que es lo
 *   que funciona. Dos sans parecidas entre si, no.
 *
 * ⚠️ Solo se cargan los pesos que se usan. Cada peso y cada estilo es un archivo
 *    mas que descarga la visitante; la italica hace falta porque el acento de
 *    los titulares ("tecnica.") va en cursiva.
 */
const serifFont = Bodoni_Moda({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: ["400", "500", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

/*
 * Posicionamiento (2026-11-09). `metadataBase` resuelve las rutas relativas
 * (imagen, canonical) contra el dominio de verdad: sin el, Google veria
 * direcciones de vercel.app. La imagen es la que sale al pegar el enlace en
 * WhatsApp o Instagram; cada pagina puede poner la suya.
 */
export const metadata: Metadata = {
  metadataBase: new URL("https://bruneladance.com"),
  title: "Brunela Dance Trainer · Clases de ballet online y preparación para bailarines",
  applicationName: "Brunela Dance Trainer",
  description: "Estudio online de ballet en español, desde Barcelona. Clases grabadas y en vivo, planes de trabajo, PBT, Pilates y flexibilidad para bailarines. 7 días gratis.",
  openGraph: {
    type: "website",
    siteName: "Brunela Dance Trainer",
    locale: "es_ES",
    images: [{ url: "/brand/compartir.png", width: 1200, height: 630, alt: "Brunela Dance Trainer" }],
  },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: "/brand/isologo-icon.png",
    apple: "/brand/isologo-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={`${bodyFont.variable} ${displayFont.variable} ${scriptFont.variable} ${serifFont.variable} ${fuenteSistema.variable} ${fuenteTitulos.variable}`} suppressHydrationWarning>
        {/* ?ref=<codigo>: guarda la invitacion hasta que se registre (referidos). */}
        <GuardarReferido />
        <PublicLanguageProvider>
          {children}
        </PublicLanguageProvider>
        {/* Visitas y pais, que es lo que falta para el embudo
            visitas -> registros -> pagos. Va aca y no en un layout mas adentro
            porque el embudo arranca en la landing publica.

            Sin cookies ni identificadores por persona: no hace falta banner de
            consentimiento, y es la razon por la que se eligio esto en vez de
            preguntarle el pais a la alumna en el alta. Cada pregunta de mas en
            el registro es gente que lo abandona.

            El panel vive en Vercel > Analytics. Hay que ACTIVARLO ahi una vez;
            este componente solo no alcanza. */}
        <Analytics />
      </body>
    </html>
  );
}
