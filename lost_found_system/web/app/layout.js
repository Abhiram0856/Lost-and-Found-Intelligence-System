import './globals.css';

export const metadata = {
  title: 'Lost and Found Intelligence System',
  description: 'Campus lost & found with MySQL + ChromaDB semantic matching',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
