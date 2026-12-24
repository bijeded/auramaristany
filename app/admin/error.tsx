"use client";

import { ErrorMessage, type ErrorPageProps } from "@/components/status/ErrorMessage";

export default function AdminError({ retry }: ErrorPageProps) {
  return <ErrorMessage retry={retry} />;
}
