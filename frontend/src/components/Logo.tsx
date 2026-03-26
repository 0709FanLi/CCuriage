interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  onClick?: () => void;
  className?: string;
  priority?: boolean;
}

const sizeClasses = {
  sm: "h-8",
  md: "h-12",
  lg: "h-20",
};

export const Logo = ({
  size = "md",
  showText = true,
  onClick,
  className,
  priority = false,
}: LogoProps) => {
  return (
    <div className={`flex items-center ${className || ""}`} onClick={onClick}>
      <picture>
        <source srcSet="/assets/logo.avif" type="image/avif" />
        <source srcSet="/assets/logo.webp" type="image/webp" />
        <img
          src="/assets/logo.webp"
          alt="CuriAge Logo"
        className={`${sizeClasses[size]} w-auto object-contain`}
          width={313}
          height={94}
          fetchpriority={priority ? "high" : "auto"}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
        />
      </picture>
    </div>
  );
};
