import type { Metadata } from 'next';
import { IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const uiSans = IBM_Plex_Sans({
  variable: '--font-ui',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const uiMono = IBM_Plex_Mono({
  variable: '--font-code',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'MotionFX Studio — Motion Graphics Creator',
  description: 'A browser-based motion graphics editor: shapes, kinetic text, keyframes, video clips and WebM export.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${uiSans.variable} ${uiMono.variable} h-full dark antialiased`}>
      <body className="h-screen w-screen overflow-hidden flex flex-col bg-[#0e0e10] text-zinc-100">
        {children}
      </body>
    </html>
  );
}
