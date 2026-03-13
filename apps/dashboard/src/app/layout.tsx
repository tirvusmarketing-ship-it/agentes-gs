import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { IBM_Plex_Mono, Space_Grotesk } from 'next/font/google';
import { DashboardShell } from '../components/dashboard-shell';
import './globals.css';

const displayFont = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
  weight: ['400', '500', '700'],
});

const monoFont = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  weight: ['400', '500', '600'],
});

const pixelFont = localFont({
  src: '../fonts/FSPixelSansUnicode-Regular.ttf',
  variable: '--font-pixel',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'GS Group OS',
  description: 'Central operacional premium dos agentes de IA da GS Group',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={`${displayFont.variable} ${monoFont.variable} ${pixelFont.variable}`}>
        <DashboardShell>{children}</DashboardShell>
      </body>
    </html>
  );
}
