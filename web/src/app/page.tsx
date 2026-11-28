import { Cover, SKIP_COVER } from "@/components/cover/Cover";
import { Story } from "@/components/story/Story";

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SKIP_COVER }} />
      <Cover />
      <main className="overflow-x-clip">
        <Story />
      </main>
    </>
  );
}
