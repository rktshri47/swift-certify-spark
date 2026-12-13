import logo from "@/assets/cergema-logo.webp";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src={logo} alt="CerGeMA logo" width={36} height={36} decoding="async" className="size-9 object-contain" />
      {!compact && <span className="font-display text-xl font-semibold">CerGeMA</span>}
    </div>
  );
}
