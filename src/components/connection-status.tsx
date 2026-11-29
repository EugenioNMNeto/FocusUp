"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function ConnectionStatus() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const [reconnected, setReconnected] = useState(false);
  useEffect(() => {
    const connected = () => setReconnected(true);
    const disconnected = () => setReconnected(false);
    window.addEventListener("online", connected);
    window.addEventListener("offline", disconnected);
    return () => {
      window.removeEventListener("online", connected);
      window.removeEventListener("offline", disconnected);
    };
  }, []);
  return <div role="status" aria-live="polite" className={!online || reconnected ? "border-b border-border bg-muted px-5 py-3 text-center text-sm" : "sr-only"}>
    {!online ? "Você está sem conexão. Aguarde a reconexão antes de enviar dados; nada será salvo offline." : reconnected ? "Conexão restabelecida. Tente novamente a última ação; envios não são repetidos automaticamente." : ""}
  </div>;
}
