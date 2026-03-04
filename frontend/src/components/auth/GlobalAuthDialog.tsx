import { useEffect, useState } from "react";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useNavigate } from "react-router-dom";

const AUTH_REQUIRED_EVENT = "ccuriage:auth-required";

export const GlobalAuthDialog = () => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(AUTH_REQUIRED_EVENT, handler);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, handler);
  }, []);

  return (
    <AuthDialog
      open={open}
      onOpenChange={setOpen}
      onLoginSuccess={() => {
        setOpen(false);
        navigate("/video/topic");
      }}
    />
  );
};
