import { readFile } from "fs/promises";
import { join } from "path";
import { getCurrentUser } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Unauthorized", { status: 401 });
  }

  const filePath = join(process.cwd(), "docs", "household-calendar-blog.html");
  const html = await readFile(filePath);

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}
