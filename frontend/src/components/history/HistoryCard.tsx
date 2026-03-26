import { Video, Image as ImageIcon, Clock, Play } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CreationHistoryItem } from "@/types/history";
import { format } from "date-fns";
import { zhCN } from "date-fns/locale";

interface HistoryCardProps {
  item: CreationHistoryItem;
  onClick: () => void;
}

export const HistoryCard = ({ item, onClick }: HistoryCardProps) => {
  const isVideo = item.type === "video";
  const videoUrl = item.outputUrl;

  return (
    <Card
      onClick={onClick}
      className="group relative overflow-hidden cursor-pointer bg-card/50 backdrop-blur-sm border-border/50 hover:border-primary/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/10 w-full"
    >
      {/* Media Area */}
      <div className="relative aspect-video bg-muted overflow-hidden flex items-center justify-center bg-black/80">
        {isVideo && videoUrl ? (
          <video
            src={videoUrl}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-105"
            onLoadedData={(event) => {
              event.currentTarget.currentTime = 0.01;
              event.currentTarget.pause();
            }}
          />
        ) : (
          <img
            src={item.thumbnail}
            alt={item.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
        
        {/* Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        
        {/* Type Badge */}
        <Badge
          variant="secondary"
          className="absolute top-3 left-3 bg-background/80 backdrop-blur-sm"
        >
          {isVideo ? (
            <>
              <Video className="w-3 h-3 mr-1" />
              视频
            </>
          ) : (
            <>
              <ImageIcon className="w-3 h-3 mr-1" />
              图文
            </>
          )}
        </Badge>

        {/* Play button overlay for videos */}
        {isVideo && (
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
            <div className="w-14 h-14 rounded-full bg-primary/90 backdrop-blur-sm flex items-center justify-center shadow-lg">
              <Play className="w-6 h-6 text-primary-foreground ml-1" />
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 space-y-3">
        {/* Topic (blue text) */}
        {item.topic.title && (
          <div className="text-primary font-semibold text-sm">
            {item.topic.title}
          </div>
        )}

        {/* Video Title */}
        <h3 className="font-semibold text-foreground line-clamp-3 text-sm text-muted-foreground group-hover:text-foreground transition-colors">
          {item.template.name || item.title}
        </h3>

        {/* Created time */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-2">
          <Clock className="w-3 h-3" />
          <span>{format(item.createdAt, "MM月dd日 HH:mm", { locale: zhCN })}</span>
        </div>
      </div>
    </Card>
  );
};
