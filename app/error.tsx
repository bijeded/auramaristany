"use client";

import { ErrorMessage, type ErrorPageProps } from "@/components/status/ErrorMessage";

export default function RootError({ retry }: ErrorPageProps) {
  return <ErrorMessage retry={retry} fullScreen />;
}
