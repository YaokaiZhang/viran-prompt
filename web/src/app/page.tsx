import { Cover, SKIP_COVER } from "@/components/cover/Cover";
import { Story } from "@/components/story/Story";
import { forecastSeal } from "@/lib/forecast";

export default function Home() {
  const { hash, frozen } = forecastSeal();
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SKIP_COVER }} />
      <Cover />
      <main className="overflow-x-clip">
        <Story hash={hash} frozen={frozen} />
      </main>
    </>
  );
}
