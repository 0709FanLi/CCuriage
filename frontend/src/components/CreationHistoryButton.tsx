import { useNavigate } from "react-router-dom";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type CreationHistoryButtonProps = {
  onClick?: () => void;
};

export const CreationHistoryButton = ({ onClick }: CreationHistoryButtonProps) => {
  const navigate = useNavigate();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => (onClick ? onClick() : navigate("/history"))}
          className="relative h-9 w-9 rounded-full hover:bg-primary/10 transition-colors group"
          data-testid="history-button"
        >
          <History className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
          {/* Notification dot for new items */}
          <span className="absolute top-1 right-1 w-2 h-2 bg-primary rounded-full animate-pulse" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p>创作历史</p>
      </TooltipContent>
    </Tooltip>
  );
};
