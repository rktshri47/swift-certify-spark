import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { copyPartnerLogoFromLink } from "@/lib/staff-data.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Shared link importer: the parent receives a stored asset, never an external image URL. */
export function PartnerLogoLink({ organizationId, name, disabled = false, onSaved }: {
  organizationId: string;
  name: string;
  disabled?: boolean;
  onSaved: (ref: string, url: string) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const copy = useServerFn(copyPartnerLogoFromLink);
  const mutation = useMutation({
    mutationFn: async () => {
      const result = await copy({ data: { organizationId, link: link.trim() } });
      if (!result.ok) throw new Error(result.message);
      await onSaved(result.ref, result.url);
    },
    onSuccess: () => { setOpen(false); setLink(""); setMessage(""); },
    onError: (error) => setMessage(error instanceof Error ? error.message : "The logo could not be saved. Please try again."),
  });
  return <>
    <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => { setMessage(""); setOpen(true); }}>Use link</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!mutation.isPending) setOpen(value); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Logo from a link</DialogTitle>
          <DialogDescription>{name || "Co-host or sponsor"}: Utsara saves its own copy, so changes to the original link will not affect this logo.</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (link.trim() && !mutation.isPending) { setMessage(""); mutation.mutate(); } }}>
          <Input aria-label="Direct image link" type="url" placeholder="https://college.edu/logo.png" maxLength={2000} value={link} disabled={mutation.isPending} onChange={(e) => setLink(e.target.value)} />
          <p className="text-xs text-muted-foreground">Use a direct PNG, JPG or WebP image link, under 2 MB—not a web page. Only use logos you have permission to use.</p>
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={mutation.isPending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!link.trim() || mutation.isPending}>{mutation.isPending ? "Saving…" : "Save logo"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}