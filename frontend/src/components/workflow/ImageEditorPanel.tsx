import { useMemo } from "react";
import { useLocation, useParams } from "react-router-dom";

import { env } from "@/shared/config/env";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { base64url_encode_json } from "@/shared/utils/base64url";
import { useAuthStore } from "@/features/auth/store";
import type { TemplatedTemplate } from "@/features/templated/types";
import { useWorkflow } from "@/context/WorkflowContext";

type LocationState = { template?: TemplatedTemplate };

export const ImageEditorPanel = () => {
  const { templateId: template_id } = useParams();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const { selectedTemplate } = useWorkflow();

  const embed_id = env.templatedEmbedId;
  const template = (location.state as LocationState | null)?.template;
  const effective_template_id = template_id || selectedTemplate?.id || "";

  const editor_url = useMemo(() => {
    if (!effective_template_id || !embed_id) return null;
    const metadata = base64url_encode_json({
      userId: user?.id,
      templateId: effective_template_id,
      templateName: template?.name ?? selectedTemplate?.name,
      thumbnailUrl: template?.thumbnailUrl ?? selectedTemplate?.thumbnail,
    });

    const url = new URL(`https://app.templated.io/editor/${effective_template_id}`);
    url.searchParams.set("embed", embed_id);
    url.searchParams.set("clone", "true");
    url.searchParams.set("metadata", metadata);
    return url.toString();
  }, [
    embed_id,
    effective_template_id,
    selectedTemplate?.name,
    selectedTemplate?.thumbnail,
    template?.name,
    template?.thumbnailUrl,
    user?.id,
  ]);

  if (!embed_id) {
    return (
      <div className="container mx-auto px-6 py-10">
        <Alert>
          <AlertTitle>需要配置嵌入编辑器 Embed ID</AlertTitle>
          <AlertDescription>
            请在前端环境变量中加入 <code>VITE_TEMPLATED_EMBED_ID</code>，值来自 Templated 控制台的
            Embedded Editor 配置（Embed Setup）。
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!effective_template_id) {
    return <div className="container mx-auto px-6 py-10 text-muted-foreground">缺少 templateId</div>;
  }

  return (
    <div className="w-full h-full">
      <embed src={editor_url ?? ""} style={{ width: "100%", height: "100%", border: "none" }} />
    </div>
  );
};

