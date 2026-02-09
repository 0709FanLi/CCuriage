import { Video, Image, Clock, Play } from "lucide-react";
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
  const isDraft = Boolean(item.isDraft);

  return (
    <Card
      onClick={onClick}
      className="group relative overflow-hidden cursor-pointer bg-card/50 backdrop-blur-sm border-border/50 hover:border-primary/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/10"
    >
      {/* Thumbnail */}
      <div className="relative aspect-video bg-muted overflow-hidden">
        <img
          src={item.thumbnail}
          alt={item.title}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        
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
              <Image className="w-3 h-3 mr-1" />
              图文
            </>
          )}
        </Badge>

        {isDraft ? (
          <Badge className="absolute top-3 right-3 bg-primary text-primary-foreground">
            草稿
          </Badge>
        ) : null}

        {/* Duration for videos */}
        {isVideo && item.duration && (
          <Badge
            variant="secondary"
            className="absolute bottom-3 right-3 bg-black/70 text-white backdrop-blur-sm"
          >
            {item.duration}
          </Badge>
        )}

        {/* Play button overlay for videos */}
        {isVideo && (
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="w-14 h-14 rounded-full bg-primary/90 backdrop-blur-sm flex items-center justify-center shadow-lg">
              <Play className="w-6 h-6 text-primary-foreground ml-1" />
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 space-y-3">
        {/* Title */}
        <h3 className="font-semibold text-foreground line-clamp-2 group-hover:text-primary transition-colors">
          {item.title}
        </h3>

        {/* Topic & Template */}
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="text-xs bg-primary/5 border-primary/20">
            {item.topic.title}
          </Badge>
          <Badge variant="outline" className="text-xs bg-accent/5 border-accent/20">
            {item.template.name}
          </Badge>
        </div>

        {/* Created time */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="w-3 h-3" />
          <span>{format(item.createdAt, "MM月dd日 HH:mm", { locale: zhCN })}</span>
        </div>
      </div>
    </Card>
  );
};
