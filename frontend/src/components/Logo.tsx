import logo from "@/assets/logo.png";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  onClick?: () => void;
  className?: string;
}

const sizeClasses = {
  sm: "h-8",
  md: "h-12",
  lg: "h-20",
};

export const Logo = ({ size = "md", showText = true, onClick, className }: LogoProps) => {
  return (
    <div className={`flex items-center ${className || ''}`} onClick={onClick}>
      <img 
        src={logo} 
        alt="CuriAge Logo" 
        className={`${sizeClasses[size]} w-auto object-contain`}
      />
    </div>
  );
};
