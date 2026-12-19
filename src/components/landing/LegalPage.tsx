import { ArrowLeft } from 'lucide-react';

export type LegalPageKind = 'privacy' | 'terms' | 'cookies';

// TODO: replace with your real business details before launch.
const COMPANY = 'Urban Crave';
const CONTACT_EMAIL = 'support@urbancrave.example';
const LAST_UPDATED = '19 December 2026';

type Section = { title: string; body: string[] };

const PAGES: Record<LegalPageKind, { title: string; intro: string; sections: Section[] }> = {
  privacy: {
    title: 'Privacy Policy',
    intro: `This policy explains what personal information ${COMPANY} ("we", "us") collects when you browse our menu, place an order or sign in, how we use it, and the choices you have.`,
    sections: [
      {
        title: '1. Information we collect',
        body: [
          'Account details: name, email address, mobile number and sign-in method (email/password, phone OTP or Google).',
          'Order details: items ordered, table number, order notes, payment method and UPI reference you choose to enter.',
          'Delivery details: delivery address and, only when you tap "Detect Location", your device GPS coordinates to check you are inside the delivery radius.',
          'Technical data: device/browser type and basic logs needed to keep the service secure.',
        ],
      },
      {
        title: '2. How we use it',
        body: [
          'To accept, prepare, deliver and bill your orders, and to call you to confirm Cash on Delivery orders.',
          'To show your order history, saved addresses and live order status.',
          'To prevent fraud and abuse, and to meet legal and tax obligations.',
          'We do not sell your personal information.',
        ],
      },
      {
        title: '3. Who we share it with',
        body: [
          'The cafe you order from (name, phone, address and order contents) so they can fulfil your order.',
          'Service providers that run the platform, such as hosting, database, authentication (Firebase) and messaging providers, who may process data only on our instructions.',
          'Authorities when required by law.',
        ],
      },
      {
        title: '4. Payments',
        body: [
          'UPI payments are made directly to the cafe through your UPI app. We do not receive or store your UPI PIN, card numbers or bank credentials.',
        ],
      },
      {
        title: '5. Retention',
        body: [
          'We keep account and order records for as long as your account is active and as needed for accounting and legal purposes, then delete or anonymise them.',
        ],
      },
      {
        title: '6. Your choices and rights',
        body: [
          'You can view or update your profile and saved addresses in the app, deny location permission in your device settings, and ask us to access, correct or delete your data by emailing us.',
        ],
      },
      {
        title: '7. Security and children',
        body: [
          'We use reasonable safeguards, but no online service is perfectly secure. The service is not intended for children under 13.',
        ],
      },
      {
        title: '8. Changes and contact',
        body: [
          'We may update this policy and will change the "last updated" date above when we do.',
          `Questions or requests: ${CONTACT_EMAIL}`,
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    intro: `By using the ${COMPANY} website or app you agree to these terms. If you do not agree, please do not use the service.`,
    sections: [
      {
        title: '1. The service',
        body: [
          `${COMPANY} provides an online menu and ordering platform that connects you with participating cafes. The cafe, not ${COMPANY}, prepares and is responsible for the food.`,
        ],
      },
      {
        title: '2. Accounts',
        body: [
          'Provide accurate information and keep your sign-in details secure. You are responsible for activity under your account.',
        ],
      },
      {
        title: '3. Orders and pricing',
        body: [
          'Menu prices are in Indian Rupees (INR) and include or add GST and any delivery or service charges shown at checkout.',
          'An order is confirmed only when the cafe accepts it. A cafe may decline or cancel an order, for example for unavailable items or an address outside its delivery range.',
          'Availability and prices may change without notice.',
        ],
      },
      {
        title: '4. Payment',
        body: [
          'You can pay by UPI directly to the cafe or, where offered, Cash on Delivery. Please pay the exact total shown. Cash on Delivery orders may require a confirmation call.',
        ],
      },
      {
        title: '5. Delivery and dine-in',
        body: [
          'Delivery is available only within the radius set by each cafe and estimated times are not guaranteed. For dine-in orders placed by table QR code, you can pay at the counter or table.',
        ],
      },
      {
        title: '6. Cancellations and refunds',
        body: [
          'Orders cannot usually be cancelled once the kitchen has started preparing them. If there is a problem with your order, contact the cafe or us promptly and we will help resolve it, including refunds where appropriate.',
        ],
      },
      {
        title: '7. Acceptable use',
        body: [
          'Do not misuse the service, place fake orders, attempt to break its security, or use it unlawfully.',
        ],
      },
      {
        title: '8. Liability',
        body: [
          'The service is provided "as is". To the extent permitted by law, we are not liable for indirect or consequential losses, or for the acts of cafes, including food quality or allergens. Please tell the cafe about any allergies before ordering.',
        ],
      },
      {
        title: '9. Changes, law and contact',
        body: [
          'We may update these terms; continued use means you accept the updated terms. These terms are governed by the laws of India.',
          `Contact: ${CONTACT_EMAIL}`,
        ],
      },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    intro: `This page explains how ${COMPANY} uses cookies and similar browser storage.`,
    sections: [
      {
        title: '1. What we store',
        body: [
          'Essential storage: your sign-in session, your cart, your selected cafe or table, and your active order, so the site works as expected. These are required and cannot be switched off in the app.',
          'Preference storage: remembered details such as saved location or profile preferences, to save you time.',
          'Third-party services such as Firebase (authentication) and Google sign-in may set their own cookies or storage to keep you signed in and protect against abuse.',
        ],
      },
      {
        title: '2. Analytics and advertising',
        body: [
          'We do not use advertising cookies. If we add analytics in future, we will update this policy.',
        ],
      },
      {
        title: '3. Managing cookies',
        body: [
          'You can block or delete cookies and site data in your browser settings. Doing so may sign you out, empty your cart and stop parts of the service from working.',
        ],
      },
      {
        title: '4. Contact',
        body: [`Questions about this policy: ${CONTACT_EMAIL}`],
      },
    ],
  },
};

const OTHER_LINKS: { kind: LegalPageKind; label: string }[] = [
  { kind: 'privacy', label: 'Privacy' },
  { kind: 'terms', label: 'Terms' },
  { kind: 'cookies', label: 'Cookies' },
];

export function LegalPage({ kind }: { kind: LegalPageKind }) {
  const page = PAGES[kind];
  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#2B1B12]">
      <header className="border-b border-[#E3D5BE] bg-white/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <a href="#/" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#6E1414] hover:underline">
            <ArrowLeft className="w-4 h-4" />
            Back to home
          </a>
          <span className="font-serif font-bold text-[#6E1414]">{COMPANY}</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10">
        <h1 className="font-serif text-[32px] font-bold">{page.title}</h1>
        <p className="text-[12px] text-[#6B584C] mt-1">Last updated: {LAST_UPDATED}</p>
        <p className="mt-5 text-[15px] text-[#6B584C] leading-relaxed">{page.intro}</p>

        <div className="mt-8 space-y-7">
          {page.sections.map((s) => (
            <section key={s.title} className="space-y-2">
              <h2 className="font-serif text-[19px] font-bold">{s.title}</h2>
              {s.body.map((p) => (
                <p key={p} className="text-[14.5px] text-[#4A382D] leading-relaxed">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        <nav className="mt-12 pt-6 border-t border-[#E3D5BE] flex gap-5 text-[13px]">
          {OTHER_LINKS.filter((l) => l.kind !== kind).map((l) => (
            <a key={l.kind} href={`#/${l.kind}`} className="text-[#6E1414] font-semibold hover:underline">
              {l.label}
            </a>
          ))}
        </nav>
      </main>
    </div>
  );
}
