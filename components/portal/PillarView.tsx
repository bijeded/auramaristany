import type { PillarWithBlocks } from "@/lib/content/pillars";
import { BackToToday } from "./BackToToday";
import { BlockView } from "./blocks/BlockView";
import { PortalHeader } from "./PortalHeader";

export function PillarView({ pillar, dateLabel }: { pillar: PillarWithBlocks; dateLabel: string }) {
  return (
    <div style={{ background: "var(--blanco)" }}>
      <PortalHeader dateLabel={dateLabel} />
      <div className="px-4 pt-4 pb-8">
        <BackToToday />
        <h1
          className="font-head mb-5"
          style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2, overflowWrap: "anywhere" }}
        >
          {pillar.title}
        </h1>
        {pillar.blocks.map((block) => (
          <BlockView key={block.id} block={block} />
        ))}
      </div>
    </div>
  );
}
