import logo from "@/assets/cergema-logo.webp";

export function BrandMark({ compact = false, chip = false }: { compact?: boolean; chip?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src={logo} alt="CerGeMA logo" width={36} height={36} decoding="async" className={chip ? "size-9 shrink-0 rounded-lg bg-white object-contain p-1" : "size-9 object-contain"} />
      {!compact && <span className="font-display text-xl font-semibold">CerGeMA</span>}
    </div>
  );
}
