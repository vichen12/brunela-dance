import { Sk } from "@/components/skeleton";

/** El editor: barra, panel de opciones y vista previa. */
export default function Loading() {
  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Sk h={44} w={170} r={99} />
      <Sk h={74} r={24} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 18 }}>
        <Sk h={620} r={28} />
        <Sk h={620} r={30} />
      </div>
    </main>
  );
}
