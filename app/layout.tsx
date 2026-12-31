import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'work-monitor', template: '%s · work-monitor' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
