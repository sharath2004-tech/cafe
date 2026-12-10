import "./globals.css";

export const metadata = {
  title: "Urban Crave · The Kitchen — Order Online",
  description: "Urban Crave — Continental · Italian · Chinese. Scan, order, and enjoy.",
};
export const viewport = { width: "device-width", initialScale: 1 };

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#FAF6EE] text-[#2B1B12] antialiased">{children}</body>
    </html>
  );
}
