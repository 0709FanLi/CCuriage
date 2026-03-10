import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Save, Settings2, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import type { TopicUpdateRequest } from "@/features/topics/types";

type EditTopicDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTitle: string;
  initialIsTrending: boolean;
  initialLinkUrl?: string | null;
  onSave: (payload: TopicUpdateRequest) => Promise<void>;
};

function is_valid_http_url(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function EditTopicDialog({
  open,
  onOpenChange,
  initialTitle,
  initialIsTrending,
  initialLinkUrl,
  onSave,
}: EditTopicDialogProps) {
  const [title, setTitle] = useState(initialTitle);
  const [isTrending, setIsTrending] = useState(initialIsTrending);
  const [linkUrl, setLinkUrl] = useState(initialLinkUrl ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setTitle(initialTitle);
    setIsTrending(initialIsTrending);
    setLinkUrl(initialLinkUrl ?? "");
  }, [initialTitle, initialIsTrending, initialLinkUrl, open]);

  const trimmed_title = useMemo(() => title.trim(), [title]);
  const trimmed_link = useMemo(() => linkUrl.trim(), [linkUrl]);

  const reset = () => {
    setTitle(initialTitle);
    setIsTrending(initialIsTrending);
    setLinkUrl(initialLinkUrl ?? "");
    setIsSubmitting(false);
  };

  const autosize_textarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "0px";
    const maxPx = 140;
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  };

  const submit = async () => {
    if (!trimmed_title) {
      toast.error("请输入选题名称");
      return;
    }
    if (trimmed_link && !is_valid_http_url(trimmed_link)) {
      toast.error("跳转链接格式不正确（需 http/https）");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        title: trimmed_title,
        isTrending,
        linkUrl: trimmed_link ? trimmed_link : null,
      });
      toast.success("保存成功");
      onOpenChange(false);
      reset();
    } catch (e: unknown) {
      const detail =
        typeof e === "object" && e && "detail" in e ? (e as { detail?: unknown }).detail : null;
      toast.error(typeof detail === "string" && detail ? detail : "保存失败，请稍后重试");
    } finally {
      setIsSubmitting(false);
    }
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
                <Settings2 className="w-5 h-5 text-primary-foreground" />
              </div>
              <div>
                <DialogTitle className="text-xl">编辑选题</DialogTitle>
                <DialogDescription className="text-sm">
                  可修改爆款标记、选题名称与跳转链接。
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="px-6 pb-6 pt-4 space-y-4">
          <div className="grid gap-2">
            <Label>选题名称</Label>
            <Textarea
              value={title}
              maxLength={500}
              ref={textareaRef}
              rows={3}
              onChange={(e) => {
                setTitle(e.target.value);
                autosize_textarea(e.target);
              }}
              placeholder="请输入选题名称（不能为空）"
              className="min-h-[40px] max-h-[140px] resize-none bg-card/50 border-border/50"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            <div className="flex items-center justify-between">
              <div className={cn("text-xs", trimmed_title ? "text-muted-foreground" : "text-destructive")}>
                {trimmed_title ? "建议名称尽量具体，便于生成更高质量内容。" : "名称不能为空"}
              </div>
              <div className="text-xs text-muted-foreground">{title.length}/500</div>
            </div>
          </div>

          <div className="grid gap-2">
            <Label>跳转链接（可选）</Label>
            <div className="flex items-center gap-2">
              <Input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="bg-card/50 border-border/50"
              />
              <Button
                type="button"
                variant="outline"
                className="gap-2"
                disabled={!trimmed_link || !is_valid_http_url(trimmed_link)}
                onClick={() => window.open(trimmed_link, "_blank", "noreferrer")}
              >
                <ExternalLink className="w-4 h-4" />
                预览
              </Button>
            </div>
            <div className="text-xs text-muted-foreground">留空表示不跳转；保存后标题将可点击打开链接。</div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border/50 bg-muted/20 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500/20 to-amber-500/20 flex items-center justify-center">
                <TrendingUp className={cn("w-5 h-5", isTrending ? "text-orange-500" : "text-muted-foreground")} />
              </div>
              <div>
                <div className="text-sm font-medium">标记为爆款</div>
                <div className="text-xs text-muted-foreground">用于在列表中突出显示</div>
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
            disabled={isSubmitting || !trimmed_title}
            className="gradient-brand text-primary-foreground gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                保存中...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                保存
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

