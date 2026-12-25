import type { Metadata } from "next";

import { DocumentShell } from "@/app/components/DocumentShell";
import { NotFoundView } from "@/app/components/NotFoundView";
import { BASE_URL } from "@/app/config/constants";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: "404 — Page Not Found | HiRahmat.Dev",
  description: "The page you are looking for does not exist.",
};

export default function GlobalNotFound() {
  return (
    <DocumentShell lang="en">
      <NotFoundView locale="en" homeHref={BASE_URL} />
    </DocumentShell>
  );
}
