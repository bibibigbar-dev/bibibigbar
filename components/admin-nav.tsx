import Link from "next/link";
import { getRequestLocale } from "@/lib/get-locale";
import { getSiteCopy } from "@/lib/site-copy";

type AdminNavKey = "overview" | "blog" | "shop" | "english";

interface AdminNavProps {
  current?: AdminNavKey;
}

const blogLinks = [
  { href: "/admin", key: "overview", label: "Overview" },
  { href: "/admin/blog", key: "blog", label: "Blog" },
  { href: "/admin/shop", key: "shop", label: "Shop" },
  { href: "/english/admin", key: "english", label: "English" },
] as const;

export async function AdminNav({ current }: AdminNavProps) {
  const locale = await getRequestLocale();
  const sections = [
    { key: "blog", label: locale === "ko" ? "블로그" : "Blog", href: "/admin" },
    { key: "household", label: locale === "ko" ? "가계부" : "Household", href: "/admin/household/calendar" },
  ] as const;
  return (
    <div className="mb-8 space-y-3">
      <div className="flex flex-wrap gap-2">
        {sections.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className={`btn !min-h-10 text-sm ${
              item.key === "blog" ? "btn-primary" : "btn-secondary"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {blogLinks.map((link) => (
          <Link
            key={link.key}
            href={link.href}
            className={`btn !min-h-10 text-sm ${
              current === link.key ? "btn-primary" : "btn-secondary"
            }`}
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
