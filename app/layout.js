// Root layout for the Next.js app. The Persian SPA itself is served from public/index.html.
export const metadata = { title: 'سامانه مکاتبات اداری' };

export default function RootLayout({ children }) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
