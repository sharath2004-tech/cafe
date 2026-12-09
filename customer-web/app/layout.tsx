import "./globals.css";

export const metadata = { title: "Order online" };
export const viewport = { width: "device-width", initialScale: 1 };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className="bg-slate-50 text-slate-900">{children}</body></html>;
}
