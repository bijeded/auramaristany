import { describe, it, expect } from "vitest";
import { toBlockRows } from "@/lib/admin/block-rows";

describe("toBlockRows", () => {
  it("numera los bloques en su orden y limpia el HTML sólo en los de texto", () => {
    const html = "<p>a</p><script>x</script>";

    const rows = toBlockRows([
      { block_type: "text", content: { html } },
      { block_type: "pdf", content: { label: html } },
      { block_type: "cardio_zone2", content: {} },
    ]);

    expect(rows).toEqual([
      { block_type: "text", sort_order: 0, content: { html: "<p>a</p>" } },
      { block_type: "pdf", sort_order: 1, content: { label: html } },
      { block_type: "cardio_zone2", sort_order: 2, content: {} },
    ]);
  });
});
