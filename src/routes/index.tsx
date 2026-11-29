import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gharkhata · Personal & family money tracker" },
      { name: "description", content: "Track income and expenses for yourself and your family, by voice or by hand." },
      { property: "og:title", content: "Gharkhata · Personal & family money tracker" },
      { property: "og:description", content: "Track income and expenses for yourself and your family, by voice or by hand." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
