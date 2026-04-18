"use client";

import "@/lib/suppress-warnings";
import dynamic from "next/dynamic";

const AetherMap3D = dynamic(() => import("@/components/AetherMap3D"), {
  ssr: false,
});

export default function EntryPage() {
  return (
    <main className="w-full h-screen bg-[#2a1b10]">
      <AetherMap3D />
    </main>
  );
}
