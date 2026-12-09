import type { CatalogItem, Settings } from "./types";

export function formatPhone(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw;
}

// Máscara progressiva para o campo de telefone enquanto o doador digita.
export function maskPhone(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
}

// Direto no api.whatsapp.com: o redirecionamento do wa.me troca os emojis por "�".
export function whatsappLink(phone: string, text?: string) {
  let d = phone.replace(/\D/g, "");
  if (d.length <= 11) d = `55${d}`;
  return `https://api.whatsapp.com/send?phone=${d}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
}

/** Abre o WhatsApp com o texto pronto, para a pessoa escolher o contato (ou a si mesma). */
export const whatsappShareLink = (text: string) =>
  `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------- mensagens de WhatsApp ao doador

export type MessageKind = "confirmacao" | "lembrete" | "agradecimento";

/** Uma mensagem para cada situação da doação. Os textos padrão são iguais aos defaults do banco. */
export const WA_MESSAGES: Record<
  MessageKind,
  { label: string; sent: string; when: string; action: string; required: string[]; default: string }
> = {
  confirmacao: {
    label: "Confirmação",
    sent: "enviada",
    when: "Nada recebido ainda: enviar quando a pessoa registra a doação.",
    action: "Enviar confirmação",
    required: ["{nome}", "{itens}"],
    default:
      "Olá, {nome}! Aqui é da Missão Angelim 🎄\nRecebemos o registro da sua doação para a Ceia de Natal 2026 (protocolo {protocolo}):\n{itens}\n\nAs entregas são até {prazo}, em {local}.\n📌 Sempre que fizer uma entrega (ou enviar um PIX), nos avise por aqui para registrarmos.\n\nObrigado por fazer parte!",
  },
  lembrete: {
    label: "Lembrete",
    sent: "enviado",
    when: "Recebido em parte: lembrar o que ainda falta.",
    action: "Enviar lembrete",
    required: ["{nome}", "{faltando}"],
    default:
      "Olá, {nome}! Aqui é da Missão Angelim 🎄\nJá recebemos parte da sua doação (protocolo {protocolo}), muito obrigado! Ainda falta:\n{faltando}\n\nVocê pode entregar até {prazo}, em {local}.\n📌 Quando fizer a entrega (ou enviar o PIX), nos avise por aqui para registrarmos. Qualquer dúvida, é só responder esta mensagem.",
  },
  agradecimento: {
    label: "Agradecimento",
    sent: "enviado",
    when: "Tudo recebido: agradecer e confirmar a entrega.",
    action: "Enviar agradecimento",
    required: ["{nome}", "{itens}"],
    default:
      "Olá, {nome}! Aqui é da Missão Angelim 🎄\n✅ Confirmamos o recebimento de todos os itens da sua doação (protocolo {protocolo}):\n{itens}\n\nMuito obrigado por fazer parte da Ceia de Natal 2026!",
  },
};

/** Qual mensagem cabe agora: depende de quantos itens já foram recebidos. */
export const messageKind = (total: number, missing: number): MessageKind =>
  missing === 0 ? "agradecimento" : missing < total ? "lembrete" : "confirmacao";

/** Modelo salvo nas Configurações, ou o padrão enquanto a migração não rodou. */
export const messageTemplate = (s: Partial<Settings> | null, kind: MessageKind) =>
  s?.[`wa_${kind}`] ?? WA_MESSAGES[kind].default;

/** Troca {marcador} pelo valor; marcador desconhecido fica visível para o admin notar o erro. */
export const fillTemplate = (tpl: string, vars: Record<string, string>) =>
  tpl
    .replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Mensagem pronta para o doador. items/missing vêm como "Arroz 5kg x1". */
export function donorMessage(
  tpl: string,
  d: { name: string; protocol: number; items: string[]; missing: string[]; deadline: string; place: string },
) {
  const list = (l: string[]) => l.map((s) => `• ${s}`).join("\n");
  return fillTemplate(tpl, {
    nome: d.name.split(" ")[0],
    protocolo: protocolLabel(d.protocol),
    itens: list(d.items),
    faltando: list(d.missing),
    prazo: d.deadline,
    local: d.place,
  });
}

export const brl =(n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const protocolLabel = (n: number) => `#${String(n).padStart(4, "0")}`;

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Fortaleza",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function isFormOpen(s: Settings) {
  return s.form_open && (!s.closes_at || new Date(s.closes_at) > new Date());
}

export function groupByCategory(items: CatalogItem[]) {
  const groups = new Map<string, CatalogItem[]>();
  for (const it of items) {
    if (!groups.has(it.category)) groups.set(it.category, []);
    groups.get(it.category)!.push(it);
  }
  return [...groups.entries()];
}

const ERRORS: Record<string, string> = {
  FORM_CLOSED: "As doações estão encerradas no momento.",
  INVALID_NAME: "Informe o nome completo.",
  INVALID_EMAIL: "Informe um e-mail válido.",
  INVALID_PHONE: "Informe um telefone válido com DDD.",
  NO_ITEMS: "Escolha pelo menos um item.",
  INVALID_QTY: "Quantidade inválida.",
  ITEM_UNAVAILABLE: "Um dos itens não está mais disponível.",
  OVER_LIMIT: "A quantidade ultrapassa o saldo disponível do item.",
  NOT_ADMIN: "Sua conta não tem permissão de administrador.",
  NOT_FOUND: "Registro não encontrado (talvez já tenha sido alterado).",
  REASON_REQUIRED: "Informe o motivo.",
  LAST_ITEM: "A doação precisa ter pelo menos um item. Para cancelar tudo, anule a doação.",
  LIMIT_BELOW_COMMITTED: "O limite não pode ser menor que a quantidade já prometida.",
  INVALID_TEMPLATE: "A mensagem do WhatsApp precisa ter {nome} e {itens}.",
};

/** Converte "OVER_LIMIT:14" em { code, itemId, message }. */
export function parseDbError(message: string | undefined) {
  if (message?.includes("items_name_key")) {
    return { code: "DUPLICATE_ITEM", itemId: undefined, message: "Já existe um item com esse nome." };
  }
  const [code, arg] = (message ?? "").split(":");
  return {
    code,
    itemId: arg ? Number(arg) : undefined,
    message: ERRORS[code] ?? "Não foi possível concluir. Tente novamente.",
  };
}
