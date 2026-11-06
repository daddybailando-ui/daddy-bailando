import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { ComponentGallery } from "./Gallery";

export const metadata: Metadata = { title: "Components", robots: { index: false, follow: false } };

/** Design-system showcase (M0). Hidden in production unless SHOW_DEV_PAGES=1. */
export default async function ComponentsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (process.env.NODE_ENV === "production" && process.env.SHOW_DEV_PAGES !== "1") notFound();
  return <ComponentGallery locale={locale} />;
}
