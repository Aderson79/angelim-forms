"use client";

import { donorMessage, type MessageKind, WA_MESSAGES } from "@/lib/format";
import { useState } from "react";

// Doação de exemplo para a prévia; o que falta muda conforme a mensagem.
const SAMPLE_ITEMS = ["Arroz 5kg x1", "Frango 2kg x2", "Óleo 2L x2"];
const SAMPLE_MISSING: Record<MessageKind, string[]> = {
  confirmacao: SAMPLE_ITEMS,
  lembrete: ["Óleo 2L x2"],
  agradecimento: [],
};
const KINDS = Object.keys(WA_MESSAGES) as MessageKind[];

/** Os três modelos de mensagem do WhatsApp, com prévia. Os marcadores obrigatórios não podem ser apagados. */
export function WhatsAppTemplates({
  values,
  onChange,
  deadline,
  place,
}: {
  values: Record<MessageKind, string>;
  onChange: (kind: MessageKind, v: string) => void;
  deadline: string;
  place: string;
}) {
  const [kind, setKind] = useState<MessageKind>("confirmacao");
  const [blocked, setBlocked] = useState(false);
  const meta = WA_MESSAGES[kind];
  const preview = donorMessage(values[kind], {
    name: "Maria da Silva",
    protocol: 42,
    items: SAMPLE_ITEMS,
    missing: SAMPLE_MISSING[kind],
    deadline,
    place,
  });
  const req = meta.required.join(" e ");

  return (
    <section className="card space-y-4 p-6">
      <h2 className="display text-3xl">Mensagens do WhatsApp</h2>
      <p className="text-sm text-muted">
        Na aba Doações, o botão do WhatsApp sugere a mensagem certa para a situação de cada doação. Os marcadores
        entre chaves são trocados pelos dados do doador: <code>{"{nome}"}</code>, <code>{"{protocolo}"}</code>,{" "}
        <code>{"{itens}"}</code> (tudo o que doou), <code>{"{faltando}"}</code> (o que ainda não chegou),{" "}
        <code>{"{prazo}"}</code> e <code>{"{local}"}</code> (da entrega física).
      </p>

      <div role="tablist" aria-label="Mensagem" className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === kind}
            onClick={() => {
              setKind(k);
              setBlocked(false);
            }}
            className={`btn px-4 py-1.5 text-xs ${
              k === kind ? "bg-forest text-white" : "border border-line bg-white text-ink hover:border-forest"
            }`}
          >
            {WA_MESSAGES[k].label}
          </button>
        ))}
      </div>
      <p className="text-sm">
        <b>{meta.when}</b> <span className="text-muted">Obrigatórios: {req}.</span>
      </p>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <textarea
            aria-label={`Mensagem de ${meta.label.toLowerCase()}`}
            className="field min-h-72 font-mono text-sm leading-relaxed"
            value={values[kind]}
            onChange={(e) => {
              const v = e.target.value;
              const ok = meta.required.every((k) => v.includes(k));
              setBlocked(!ok);
              if (ok) onChange(kind, v);
            }}
          />
          {blocked && (
            <p role="alert" className="text-xs font-semibold text-wine">
              {req} não podem ser apagados: eles mostram o nome e as doações de cada pessoa.
            </p>
          )}
          <button
            type="button"
            className="btn-outline px-4 py-1.5 text-xs"
            onClick={() => {
              setBlocked(false);
              onChange(kind, meta.default);
            }}
          >
            Restaurar texto padrão
          </button>
        </div>

        <div className="space-y-2">
          <span className="text-sm font-semibold">Prévia no WhatsApp</span>
          {/* Conversa no estilo do WhatsApp: a igreja envia, então o balão é verde à direita. */}
          <div className="flex min-h-72 flex-col justify-end rounded-xl bg-[#efeae2] p-4">
            <div className="ml-auto max-w-[90%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 pb-1.5 pt-2 text-[14px] leading-snug text-[#111b21] shadow-[0_1px_0.5px_rgb(0_0_0/0.13)]">
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{preview}</p>
              <p className="mt-0.5 text-right text-[11px] text-[#667781]">
                10:30 <span className="text-[#53bdeb]">✓✓</span>
              </p>
            </div>
          </div>
          <p className="text-xs text-muted">Exemplo: doação de Maria da Silva, protocolo #0042.</p>
        </div>
      </div>
    </section>
  );
}
