import { useMemo, useRef, useState } from "react";
import { Plus, Sparkles, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";
import type { TopicCategory, TopicCreateRequest } from "@/features/topics/types";

type AllowedCategory = Exclude<TopicCategory, "recommended" | "custom">;

const CATEGORY_OPTIONS: Array<{ value: AllowedCategory; label: string }> = [
  { value: "people", label: "健康人物" },
  { value: "behavior", label: "行为健康" },
  { value: "medical", label: "医疗健康" },
  { value: "device", label: "健康器械" },
  { value: "nutrition", label: "营养健康" },
];

type NewTopicDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCategory?: AllowedCategory;
  onCreate: (payload: TopicCreateRequest) => Promise<void>;
};

export function NewTopicDialog({
  open,
  onOpenChange,
  defaultCategory,
  onCreate,
}: NewTopicDialogProps) {
  const [category, setCategory] = useState<AllowedCategory>(defaultCategory ?? "people");
  const [title, setTitle] = useState("");
  const [isTrending, setIsTrending] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const trimmedTitle = useMemo(() => title.trim(), [title]);

  const reset = () => {
    setCategory(defaultCategory ?? "people");
    setTitle("");
    setIsTrending(false);
    setIsSubmitting(false);
  };

  const submit = async () => {
    if (!trimmedTitle) {
      toast.error("请输入选题标题");
      return;
    }
    setIsSubmitting(true);
    try {
      await onCreate({ title: trimmedTitle, category, isTrending });
      toast.success("新增成功");
      onOpenChange(false);
      reset();
    } catch (e: unknown) {
      const detail =
        typeof e === "object" && e && "detail" in e ? (e as { detail?: unknown }).detail : null;
      toast.error(typeof detail === "string" && detail ? detail : "新增失败，请稍后重试");
    } finally {
      setIsSubmitting(false);
    }
  };

  const autosize_textarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "0px";
    const maxPx = 120;
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent className="p-0 overflow-hidden bg-background/95 backdrop-blur-xl border-border/50">
        <div className="relative px-6 pt-7 pb-5 bg-gradient-to-br from-primary/10 via-accent/5 to-purple-500/10">
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-accent/20 blur-2xl rounded-full" />
          </div>

          <DialogHeader className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl gradient-brand flex items-center justify-center shadow-glow-primary">
                <Plus className="w-5 h-5 text-primary-foreground" />
              </div>
              <div>
                <DialogTitle className="text-xl">新增选题</DialogTitle>
                <DialogDescription className="text-sm">
                  选择分类并填写标题，新增后会自动刷新列表。
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="px-6 pb-6 pt-4 space-y-4">
          <div className="grid gap-2">
            <Label>类别</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as AllowedCategory)}>
              <SelectTrigger className="bg-card/50 border-border/50">
                <SelectValue placeholder="选择类别" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label>选题</Label>
            <Textarea
              value={title}
              maxLength={200}
              ref={textareaRef}
              rows={1}
              onChange={(e) => {
                setTitle(e.target.value);
                autosize_textarea(e.target);
              }}
              placeholder="请输入选题标题（不能为空）"
              className="min-h-[40px] max-h-[120px] resize-none bg-card/50 border-border/50"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            <div className="flex items-center justify-between">
              <div className={cn("text-xs", trimmedTitle ? "text-muted-foreground" : "text-destructive")}>
                {trimmedTitle ? "建议标题尽量具体，便于后续生成更高质量内容。" : "标题不能为空"}
              </div>
              <div className="text-xs text-muted-foreground">
                {title.length}/200
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border/50 bg-muted/20 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500/20 to-amber-500/20 flex items-center justify-center">
                {isTrending ? (
                  <TrendingUp className="w-5 h-5 text-orange-500" />
                ) : (
                  <Sparkles className="w-5 h-5 text-muted-foreground" />
                )}
              </div>
              <div>
                <div className="text-sm font-medium">标记为爆款</div>
                <div className="text-xs text-muted-foreground">用于突出高热度/高转化选题</div>
              </div>
            </div>
            <Switch checked={isTrending} onCheckedChange={setIsTrending} />
          </div>
        </div>

        <DialogFooter className="px-6 pb-6">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            取消
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={isSubmitting || !trimmedTitle}
            className="gradient-brand text-primary-foreground gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                保存中...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                新增
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

