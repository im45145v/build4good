import { Avatar as BrandAvatar } from '@/components/brand/avatar';

/** Compatibility wrapper: prefer `@/components/brand/avatar` directly. */
export default function Avatar({
  name, src, size = 40, seed, lens, className,
}: { name: string; src?: string | null; size?: number; seed?: string; lens?: string | null; className?: string }) {
  return <BrandAvatar seed={seed ?? name} name={name} src={src} size={size} lens={lens} className={className} />;
}
