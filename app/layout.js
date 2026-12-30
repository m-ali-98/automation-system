import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/700.css';
import '@fontsource/vazirmatn/800.css';
import './globals.css';
import Providers from './providers';

export const metadata = {
  title: 'سامانه مکاتبات اداری',
  description: 'مدیریت مکاتبات، گردش کار، شماره‌گذاری و بایگانی اداری',
};

export const viewport = { themeColor: '#16213a', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
