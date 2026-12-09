import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/organicin-logo.png"
      alt="Organicin Scientific"
      width={size}
      height={size}
      className={cn("rounded-md object-contain", className)}
      priority
    />
  );
}