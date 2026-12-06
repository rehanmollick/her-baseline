import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Story } from "@/components/story/Story";

export function generateStaticParams() {
  return [{ slug: "maya" }, { slug: "priya" }];
}

async function StoryRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug !== "maya" && slug !== "priya") notFound();
  return <Story slug={slug} />;
}

export default function Page({ params }: PageProps<"/story/[slug]">) {
  return (
    <Suspense fallback={null}>
      <StoryRoute params={params} />
    </Suspense>
  );
}
