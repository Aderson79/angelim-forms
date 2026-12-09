"use client";

import { EditDialog, VoidDialog } from "@/components/admin/donation-dialogs";
import { Badge, LoadState, PageTitle } from "@/components/admin/ui";
import { adminRpc, findDuplicates, useAdminData } from "@/components/admin/use-admin-data";
import { downloadCsv } from "@/lib/csv";
import {
  brl,
  dateTime,
  donorMessage,
  formatPhone,
  type MessageKind,
  messageKind,
  messageTemplate,
  protocolLabel,
  WA_MESSAGES,
  whatsappLink,
} from "@/lib/format";
import { donationPdfFile, downloadDonationPdf, type DonationSummary } from "@/lib/donation-pdf";
import { createClient } from "@/lib/supabase/client";
import type { CatalogItem, Donation, Settings } from "@/lib/types";
import { useEffect, useMemo, useState } from "react";

type StatusFilter = "ativa" | "anulada" | "todas";
type ReceiptFilter = "todos" | "pendente" | "recebido";

/** Acompanhamento: o que falta receber, qual mensagem cabe agora e se ela já foi enviada. */
function followUp(d: Donation) {
  const missing = d.donation_items.filter((di) => !di.received);
  const kind = messageKind(d.donation_items.length, missing.length);
  const sentAt = d.messages_sent?.[kind];
  return { missing, kind, sentAt, due: d.status === "ativa" && !sentAt };
}

export default function DonationsPage() {
  const { catalog, donations, loaded, error, reload } = useAdminData();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ativa");
  const [receipt, setReceipt] = useState<ReceiptFilter>("todos");
  const [itemId, setItemId] = useState<number | "">("");
  const [onlyDup, setOnlyDup] = useState(false);
  const [onlyDue, setOnlyDue] = useState(false);
  const [editing, setEditing] = useState<Donation | null>(null);
  const [voiding, setVoiding] = useState<Donation | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // Configurações: modelos das mensagens do WhatsApp e dados do PDF (prazos, chave PIX, contatos).
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    createClient()
      .from("settings")
      .select("*")
      .eq("id", 1)
      .single()
      .then(({ data }) => data && setSettings(data as Settings));
  }, []);
  // Recebimentos sendo salvos: a caixa muda na hora e fica travada até o banco confirmar.
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  const byId = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);
  const isDup = useMemo(() => findDuplicates(donations), [donations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return donations.filter((d) => {
      if (status !== "todas" && d.status !== status) return false;
      if (itemId !== "" && !d.donation_items.some((di) => di.item_id === itemId)) return false;
      const allReceived = d.donation_items.every((di) => di.received);
      if (receipt === "pendente" && allReceived) return false;
      if (receipt === "recebido" && !allReceived) return false;
      if (onlyDup && !isDup(d)) return false;
      if (onlyDue && !followUp(d).due) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.email.includes(q) ||
        (qDigits.length >= 3 && d.phone.includes(qDigits)) ||
        (qDigits !== "" && d.protocol === Number(qDigits))
      );
    });
  }, [donations, search, status, itemId, receipt, onlyDup, onlyDue, isDup]);
  const dueCount = useMemo(() => donations.filter((d) => followUp(d).due).length, [donations]);

  async function run(fn: string, args: Record<string, unknown>, ok: string) {
    const err = await adminRpc(fn, args);
    setFlash(err ?? ok);
    await reload();
  }

  function exportDetailed() {
    downloadCsv("doacoes-detalhado.csv", [
      ["Protocolo", "Data", "Status", "Nome", "Telefone", "E-mail", "Categoria", "Item", "Quantidade", "Forma", "Valor PIX", "Recebido", "Recebido em", "Recebido por", "Observações", "Motivo anulação"],
      ...filtered.flatMap((d) =>
        d.donation_items.map((di) => {
          const it = byId.get(di.item_id);
          return [
            protocolLabel(d.protocol),
            dateTime(d.created_at),
            d.status,
            d.name,
            formatPhone(d.phone),
            d.email,
            it?.category,
            it?.name,
            di.quantity,
            it?.pix_price ? "PIX" : "Entrega física",
            it?.pix_price ? (di.quantity * Number(it.pix_price)).toFixed(2).replace(".", ",") : "",
            di.received ? "sim" : "não",
            di.received_at ? dateTime(di.received_at) : "",
            di.received_by ?? "",
            d.notes ?? "",
            d.void_reason ?? "",
          ];
        }),
      ),
    ]);
  }

  return (
    <>
      <PageTitle title="Doações">
        <button type="button" className="btn-outline" onClick={reload}>
          ↻ Atualizar
        </button>
        <button type="button" className="btn-primary" onClick={exportDetailed} disabled={!loaded}>
          Exportar ({filtered.length})
        </button>
      </PageTitle>

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.4fr_auto_auto] lg:items-center">
        <input
          aria-label="Buscar doações"
          className="field py-2"
          placeholder="Buscar por nome, telefone, e-mail ou protocolo"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Status" className="field py-2" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
          <option value="ativa">Ativas</option>
          <option value="anulada">Anuladas</option>
          <option value="todas">Todas</option>
        </select>
        <select aria-label="Recebimento" className="field py-2" value={receipt} onChange={(e) => setReceipt(e.target.value as ReceiptFilter)}>
          <option value="todos">Qualquer recebimento</option>
          <option value="pendente">Com pendências</option>
          <option value="recebido">Tudo recebido</option>
        </select>
        <select
          aria-label="Item"
          className="field py-2"
          value={itemId}
          onChange={(e) => setItemId(e.target.value ? Number(e.target.value) : "")}
        >
          <option value="">Todos os itens</option>
          {catalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 whitespace-nowrap text-sm font-medium">
          <input type="checkbox" checked={onlyDup} onChange={(e) => setOnlyDup(e.target.checked)} />
          Possíveis duplicados
        </label>
        <label className="flex items-center gap-2 whitespace-nowrap text-sm font-medium">
          <input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} />
          Mensagem pendente
        </label>
      </div>

      {flash && (
        <div className="mb-4 flex items-center justify-between rounded-xl bg-amber-soft px-4 py-2 text-sm font-medium text-amber">
          {flash}
          <button type="button" onClick={() => setFlash(null)} aria-label="Fechar">
            ✕
          </button>
        </div>
      )}

      <LoadState loaded={loaded} error={error} />
      {loaded && !error && (
        <>
          <p className="mb-3 text-sm text-muted">
            {filtered.length} de {donations.length} doações
            {dueCount > 0 && (
              <>
                {" · "}
                <button
                  type="button"
                  className="font-semibold text-amber underline-offset-2 hover:underline"
                  onClick={() => setOnlyDue(true)}
                >
                  {dueCount} com mensagem pendente
                </button>
              </>
            )}
          </p>
          <ul className="space-y-3">
            {filtered.map((d) => (
              <DonationCard
                key={d.id}
                donation={d}
                byId={byId}
                duplicate={isDup(d)}
                saving={saving}
                onToggleReceived={async (diId, received) => {
                  setSaving((s) => ({ ...s, [diId]: received }));
                  await run(
                    "admin_set_received",
                    { p_donation_item_id: diId, p_received: received },
                    received ? "Item marcado como recebido." : "Recebimento desfeito.",
                  );
                  setSaving((s) => {
                    const next = { ...s };
                    delete next[diId];
                    return next;
                  });
                }}
                onEdit={() => setEditing(d)}
                onVoid={() => setVoiding(d)}
                onRestore={() => run("admin_restore_donation", { p_id: d.id }, "Doação restaurada.")}
                onMessageSent={(kind) =>
                  run(
                    "admin_mark_message",
                    { p_id: d.id, p_kind: kind },
                    `Envio registrado: ${WA_MESSAGES[kind].label.toLowerCase()} de ${protocolLabel(d.protocol)}.`,
                  )
                }
                settings={settings}
              />
            ))}
            {filtered.length === 0 && <li className="card p-6 text-center text-sm text-muted">Nenhuma doação.</li>}
          </ul>
        </>
      )}

      <EditDialog
        donation={editing}
        catalog={catalog}
        onClose={() => setEditing(null)}
        onDone={async () => {
          setEditing(null);
          setFlash("Doação atualizada.");
          await reload();
        }}
      />
      <VoidDialog
        donation={voiding}
        onClose={() => setVoiding(null)}
        onDone={async () => {
          setVoiding(null);
          setFlash("Doação anulada. O saldo dos itens foi devolvido.");
          await reload();
        }}
      />
    </>
  );
}

function DonationCard({
  donation: d,
  byId,
  duplicate,
  saving,
  onToggleReceived,
  onEdit,
  onVoid,
  onRestore,
  onMessageSent,
  settings,
}: {
  settings: Settings | null;
  donation: Donation;
  byId: Map<number, CatalogItem>;
  duplicate: boolean;
  saving: Record<string, boolean>;
  onToggleReceived: (donationItemId: string, received: boolean) => void;
  onEdit: () => void;
  onVoid: () => void;
  onRestore: () => void;
  onMessageSent: (kind: MessageKind) => void;
}) {
  const voided = d.status === "anulada";
  const { missing, kind, sentAt, due } = followUp(d);
  const msg = WA_MESSAGES[kind];
  const pixTotal = d.donation_items.reduce((t, di) => {
    const p = byId.get(di.item_id)?.pix_price;
    return t + (p ? di.quantity * Number(p) : 0);
  }, 0);

  const describe = (list: typeof d.donation_items) =>
    list.map((di) => `${byId.get(di.item_id)?.name} x${di.quantity}`);

  // Mensagem sugerida para a situação atual, pelo modelo das Configurações.
  const waText = donorMessage(messageTemplate(settings, kind), {
    name: d.name,
    protocol: d.protocol,
    items: describe(d.donation_items),
    missing: describe(missing),
    deadline: settings?.delivery_deadline ?? "",
    place: settings?.delivery_place ?? "",
  });

  // Compartilhar comprovante: PDF anexado + mensagem, pelo menu de compartilhar do aparelho.
  const [share, setShare] = useState<
    { state: "idle" | "working" | "error" | "downloaded" } | { state: "ready"; file: File }
  >({ state: "idle" });

  async function openShare(file: File) {
    try {
      await navigator.share({ files: [file], text: waText });
      setShare({ state: "idle" });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return setShare({ state: "idle" }); // fechou o menu
      // iPhone: o toque "expira" enquanto o PDF é gerado; o próximo toque compartilha na hora.
      if (name === "NotAllowedError") return setShare({ state: "ready", file });
      console.error(e);
      setShare({ state: "error" });
    }
  }

  // Resumo da doação como está agora no sistema (com edições da equipe), para o PDF.
  function summary(s: Settings): DonationSummary {
    const lines = d.donation_items.map((di) => ({ it: byId.get(di.item_id), quantity: di.quantity }));
    return {
      protocol: protocolLabel(d.protocol),
      createdAt: new Date(d.created_at),
      name: d.name,
      phone: formatPhone(d.phone),
      email: d.email,
      pix: lines
        .filter((l) => l.it?.pix_price)
        .map((l) => ({ name: l.it!.name, quantity: l.quantity, value: l.quantity * Number(l.it!.pix_price) })),
      pixTotal,
      physical: lines.filter((l) => !l.it?.pix_price).map((l) => ({ name: l.it?.name ?? "?", quantity: l.quantity })),
      settings: s,
    };
  }

  const [download, setDownload] = useState<"idle" | "working" | "error">("idle");
  async function downloadReceipt() {
    if (!settings) return;
    setDownload("working");
    try {
      await downloadDonationPdf(summary(settings));
      setDownload("idle");
    } catch (e) {
      console.error(e);
      setDownload("error");
    }
  }

  async function shareReceipt() {
    if (share.state === "ready") return openShare(share.file);
    if (!settings) return;
    setShare({ state: "working" });
    try {
      const file = await donationPdfFile(summary(settings));
      if (navigator.canShare?.({ files: [file] })) return openShare(file);
      // Navegador sem compartilhamento de arquivos (comum no computador): baixa o PDF.
      const url = URL.createObjectURL(file);
      const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
      a.click();
      URL.revokeObjectURL(url);
      setShare({ state: "downloaded" });
    } catch (e) {
      console.error(e);
      setShare({ state: "error" });
    }
  }

  const shareLabel = {
    idle: "Compartilhar comprovante",
    working: "Gerando…",
    ready: "Toque para compartilhar",
    error: "Erro: tentar de novo",
    downloaded: "PDF baixado",
  }[share.state];

  return (
    <li className={`card overflow-hidden ${voided ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-muted">{protocolLabel(d.protocol)}</span>
            <span className={`font-semibold ${voided ? "line-through" : ""}`}>{d.name}</span>
            {voided && <Badge tone="wine">Anulada</Badge>}
            {duplicate && <Badge tone="amber">Possível duplicado</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span>{formatPhone(d.phone)}</span>
            <span className="break-all">{d.email}</span>
            <span>{dateTime(d.created_at)}</span>
            {pixTotal > 0 && <span className="font-semibold text-wine">PIX {brl(pixTotal)}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Abre o WhatsApp com a mensagem sugerida e registra o envio. */}
          <a
            href={whatsappLink(d.phone, waText)}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!settings}
            onClick={() => !voided && onMessageSent(kind)}
            className={`btn px-3 py-1.5 text-xs ${!settings ? "pointer-events-none opacity-50" : ""} ${
              due
                ? "bg-[#25d366] font-bold text-ink hover:bg-[#1fbe5a]"
                : "border border-[#25d366] text-[#128c4a] hover:bg-[#25d366]/10"
            }`}
          >
            {voided ? "WhatsApp" : due ? msg.action : `Reenviar ${msg.label.toLowerCase()}`}
          </a>
          <button
            type="button"
            className="btn-outline px-3 py-1.5 text-xs"
            disabled={!settings || share.state === "working"}
            onClick={shareReceipt}
            title={
              share.state === "downloaded"
                ? "Este navegador não compartilha arquivos: o PDF foi baixado para anexar no WhatsApp."
                : "Envia o PDF e a mensagem pelo WhatsApp (ou outro app)"
            }
          >
            {shareLabel}
          </button>
          <button
            type="button"
            className="btn-outline px-3 py-1.5 text-xs"
            disabled={!settings || download === "working"}
            onClick={downloadReceipt}
          >
            {download === "working" ? "Gerando…" : download === "error" ? "Erro: tentar de novo" : "Baixar comprovante"}
          </button>
          <button type="button" className="btn-outline px-3 py-1.5 text-xs" onClick={onEdit}>
            Editar
          </button>
          {voided ? (
            <button type="button" className="btn-outline px-3 py-1.5 text-xs" onClick={onRestore}>
              Restaurar
            </button>
          ) : (
            <button
              type="button"
              className="btn border border-wine/50 px-3 py-1.5 text-xs text-wine hover:bg-wine-soft"
              onClick={onVoid}
            >
              Anular
            </button>
          )}
        </div>
      </div>

      {/* Acompanhamento: o que falta, em uma linha, e a situação da mensagem. */}
      {!voided && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line bg-paper px-5 py-2 text-xs">
          <p className="min-w-0 flex-1 truncate" title={missing.length ? describe(missing).join(" · ") : undefined}>
            {kind === "agradecimento" ? (
              <b className="text-brand-strong">Tudo recebido</b>
            ) : kind === "confirmacao" ? (
              <b className="text-muted">Nada recebido ainda</b>
            ) : (
              <>
                <b className="text-wine">Falta:</b> {describe(missing).join(" · ")}
              </>
            )}
          </p>
          {due ? (
            <Badge tone="amber">{msg.label} pendente</Badge>
          ) : (
            <span className="text-muted">
              {msg.label} {msg.sent} em {sentAt && dateTime(sentAt)}
            </span>
          )}
        </div>
      )}

      <ul className="divide-y divide-line">
        {d.donation_items.map((di) => {
          const it = byId.get(di.item_id);
          const isSaving = di.id in saving;
          const received = saving[di.id] ?? di.received;
          return (
            <li key={di.id} className="flex items-center justify-between gap-3 px-5 py-2 text-sm">
              <span>
                <b>{di.quantity}x</b> {it?.name}
                {it?.pix_price ? <span className="ml-2 text-[11px] font-bold text-wine">PIX</span> : null}
              </span>
              <label
                className={`flex cursor-pointer items-center gap-2 text-xs font-semibold ${
                  received ? "text-brand-strong" : "text-muted"
                }`}
                title={di.received_at ? `Por ${di.received_by} em ${dateTime(di.received_at)}` : undefined}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#3b7a52]"
                  checked={received}
                  disabled={voided || isSaving}
                  onChange={(e) => onToggleReceived(di.id, e.target.checked)}
                />
                {isSaving ? "Salvando…" : received ? (it?.pix_price ? "PIX confirmado" : "Recebido") : "Pendente"}
              </label>
            </li>
          );
        })}
      </ul>

      {(d.notes || d.void_reason) && (
        <div className="space-y-1 border-t border-line bg-paper px-5 py-2 text-xs">
          {d.notes && (
            <p>
              <b>Obs.:</b> {d.notes}
            </p>
          )}
          {d.void_reason && (
            <p className="text-wine">
              <b>Anulada</b> por {d.voided_by} em {d.voided_at && dateTime(d.voided_at)}: {d.void_reason}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
