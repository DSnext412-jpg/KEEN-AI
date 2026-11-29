import { cn } from "../lib/utils";

interface LogoProps {
  className?: string;
  imageClassName?: string;
}

/**
 * Brand mark. `public/logo.jpg` is a white rounded tile with a black "K",
 * surrounded by a lot of black padding, so we zoom the image to fill the
 * container and hide the padding. A white backing keeps the rounded corners
 * clean in both light and dark themes.
 */
export function Logo({ className, imageClassName }: LogoProps) {
  return (
    <span
      role="img"
      aria-label="KEEN AI"
      className={cn(
        "relative inline-flex shrink-0 overflow-hidden rounded-lg bg-white",
        className,
      )}
    >
      <img
        src="/logo.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className={cn(
          "h-full w-full scale-[1.8] object-cover select-none",
          imageClassName,
        )}
      />
    </span>
  );
}
