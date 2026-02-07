import { History, LogIn, LogOut, User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/features/auth/store";
import { toast } from "@/components/ui/sonner";

interface UserAvatarProps {
  size?: "sm" | "md" | "lg";
  onLoginClick?: () => void;
  onHistoryClick?: () => void;
}

const sizeClasses = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-12 w-12",
};

export const UserAvatar = ({
  size = "md",
  onLoginClick,
  onHistoryClick,
}: UserAvatarProps) => {
  const navigate = useNavigate();
  const { user, token, logout } = useAuthStore();
  const isLoggedIn = Boolean(user && token);

  const handle_login_click = () => {
    onLoginClick?.();
  };

  const handle_history_click = () => {
    if (onHistoryClick) {
      onHistoryClick();
      return;
    }
    navigate("/history");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded-full transition-transform hover:scale-105"
          data-testid="user-avatar-trigger"
        >
          <Avatar
            className={`${sizeClasses[size]} ring-2 ring-primary/20 transition-all hover:ring-primary/40 shadow-sm`}
          >
            <AvatarImage src="" alt="用户头像" />
            <AvatarFallback className="gradient-brand text-primary-foreground">
              {user?.email?.[0]?.toUpperCase() ?? <User className="w-4 h-4" />}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-56 rounded-xl border border-border/50 bg-gradient-to-br from-card/90 via-card/70 to-card/90 backdrop-blur-md shadow-2xl ring-1 ring-inset ring-white/10 p-1"
      >
        <DropdownMenuLabel className="px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg gradient-brand flex items-center justify-center shadow-sm">
              <User className="h-4 w-4 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">我的账户</div>
              <div className="text-xs text-muted-foreground truncate">
                {isLoggedIn ? user?.email ?? "已登录" : "未登录"}
              </div>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!isLoggedIn && (
          <DropdownMenuItem
            onClick={handle_login_click}
            data-testid="menu-login-register"
            className="mx-1 rounded-lg px-3 py-2 hover:bg-primary/10"
          >
            <LogIn className="mr-2 h-4 w-4 text-primary" />
            登录 / 注册
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          data-testid="menu-history"
          onClick={handle_history_click}
          className="mx-1 rounded-lg px-3 py-2 hover:bg-accent/10"
        >
          <History className="mr-2 h-4 w-4 text-accent" />
          创作历史
        </DropdownMenuItem>
        {isLoggedIn && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="mx-1 rounded-lg px-3 py-2 text-destructive focus:text-destructive hover:bg-destructive/10"
              data-testid="menu-logout"
              onClick={() => {
                logout();
                toast.success("已退出登录");
                navigate("/");
              }}
            >
              <LogOut className="mr-2 h-4 w-4" />
              退出登录
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
