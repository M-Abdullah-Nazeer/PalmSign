import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Palm Sign — Palm-pattern digital graphics',
  description: 'Turn live hand landmark geometry into a polished experimental signature-style graphic.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
