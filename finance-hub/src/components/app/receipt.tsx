"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Paperclip, ExternalLink, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { attachReceipt, receiptUrl, removeReceipt } from "@/lib/actions/receipts";

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const RECEIPT_MAX = 5 * 1024 * 1024;

export function validateReceipt(file: File): string | null {
  if (!RECEIPT_TYPES.includes(file.type)) return "Formato não aceito. Use JPG, PNG, WEBP ou PDF.";
  if (file.size > RECEIPT_MAX) return "Arquivo maior que 5 MB.";
  return null;
}

/** Envia o arquivo ao bucket privado (pasta <espaço>/<transação>/) com a sessão do usuário e vincula à transação. */
export async function uploadReceipt(spaceId: string, txId: string, file: File): Promise<string | null> {
  const invalid = validateReceipt(file);
  if (invalid) return invalid;
  const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1];
  const path = `${spaceId}/${txId}/${crypto.randomUUID()}.${ext}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from("receipts").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return `Falha no envio: ${error.message}`;
  const res = await attachReceipt(txId, path);
  return res.ok ? null : res.error;
}

export async function openReceipt(txId: string) {
  // Abre a aba antes do await para não ser bloqueada pelo navegador.
  const win = window.open("", "_blank");
  if (win) win.opener = null;
  const res = await receiptUrl(txId);
  if (!res.ok || !res.data) {
    win?.close();
    toast.error(res.ok ? "Comprovante não encontrado." : res.error);
    return;
  }
  if (win) win.location.href = res.data.url;
  else window.location.href = res.data.url;
}

/** Campo de comprovante para uma transação já salva. */
export function ReceiptField({ spaceId, txId, hasReceipt, canWrite }: { spaceId: string; txId: string; hasReceipt: boolean; canWrite: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [has, setHas] = useState(hasReceipt);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      const err = await uploadReceipt(spaceId, txId, file);
      if (err) toast.error(err);
      else {
        toast.success("Comprovante anexado.");
        setHas(true);
        router.refresh();
      }
      if (input.current) input.current.value = "";
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2">
      <Paperclip className="size-4 text-muted-foreground" />
      <span className="text-xs text-muted-foreground">{has ? "Comprovante anexado" : "Sem comprovante"}</span>
      <div className="ml-auto flex gap-1.5">
        {has ? (
          <Button type="button" size="sm" variant="outline" onClick={() => openReceipt(txId)}>
            <ExternalLink /> Ver
          </Button>
        ) : null}
        {canWrite ? (
          <>
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
              <Upload /> {pending ? "Enviando..." : has ? "Trocar" : "Anexar"}
            </Button>
            {has ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label="Remover comprovante"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    if (!confirm("Remover o comprovante desta transação?")) return;
                    const res = await removeReceipt(txId);
                    if (!res.ok) toast.error(res.error);
                    else {
                      setHas(false);
                      toast.success(res.message ?? "Removido.");
                      router.refresh();
                    }
                  })
                }
              >
                <Trash2 />
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
      <input ref={input} type="file" accept={RECEIPT_TYPES.join(",")} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  );
}
