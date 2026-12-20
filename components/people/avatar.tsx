import { cn } from 'cn';

export default function Avatar({
  name,
  src,
  size = 40,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={style} className={cn('shrink-0 rounded-full object-cover', className)} />;
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, fontSize: Math.round(size * 0.4) }}
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-primary/15 font-heading font-medium text-primary', className)}
    >
      {name.charAt(0).toUpperCase() || '?'}
    </span>
  );
}
