import { History, LogIn } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type LoginRequiredDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogin: () => void;
};

export function LoginRequiredDialog({
  open,
  onOpenChange,
  onLogin,
}: LoginRequiredDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className="p-0 overflow-hidden bg-background/95 backdrop-blur-xl border-border/50"
        data-testid="login-required-dialog"
      >
        <div className="relative p-6 bg-gradient-to-br from-primary/10 via-accent/5 to-purple-500/10">
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-accent/20 blur-2xl rounded-full" />
          </div>

          <AlertDialogHeader className="relative z-10 space-y-3">
            <div className="flex items-center justify-center">
              <div className="w-12 h-12 rounded-2xl gradient-brand flex items-center justify-center shadow-glow-primary">
                <History className="w-6 h-6 text-primary-foreground" />
              </div>
            </div>
            <AlertDialogTitle className="text-center text-xl">
              查看创作历史需要登录
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              登录后即可查看与管理您的全部创作内容。
            </AlertDialogDescription>
          </AlertDialogHeader>
        </div>

        <div className="p-6 pt-4">
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel className="sm:mt-0">稍后再说</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onOpenChange(false);
                onLogin();
              }}
              className="gradient-brand text-primary-foreground gap-2"
              data-testid="login-required-go-login"
            >
              <LogIn className="w-4 h-4" />
              去登录
            </AlertDialogAction>
          </AlertDialogFooter>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

