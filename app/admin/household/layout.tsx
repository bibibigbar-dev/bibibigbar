import Link from "next/link";
import { logoutAction } from "@/lib/actions/auth";
import { LocaleSwitch } from "@/components/locale-switch";
import { getRequestLocale } from "@/lib/get-locale";
import { getCurrentUser } from "@/lib/queries";
import { getSiteCopy } from "@/lib/site-copy";

export default async function HouseholdLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, locale] = await Promise.all([getCurrentUser(), getRequestLocale()]);
  const nav = getSiteCopy(locale).nav;

  return (
    <>
      <header className="site-header">
        <div className="site-bar">
          <Link href="/" className="site-wordmark">
            Bibibigbar
          </Link>
          <div className="site-actions">
            <LocaleSwitch locale={locale} />
            {user ? (
              <form action={logoutAction} className="site-login">
                <button type="submit">{nav.logout}</button>
              </form>
            ) : (
              <Link href="/login" className="site-login">
                {nav.login}
              </Link>
            )}
          </div>
        </div>
      </header>
      <main id="main-content">{children}</main>
    </>
  );
}
