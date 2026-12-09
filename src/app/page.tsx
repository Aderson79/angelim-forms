import { DonationForm } from "@/components/donation-form";
import type { FormData } from "@/components/info-panel";
import { SiteFooter, SiteHeader, Sparkle } from "@/components/site-chrome";
import { createClient } from "@/lib/supabase/server";
import type { CatalogItem, Settings } from "@/lib/types";
import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <>
      {/* Hero com a identidade do Natal Solidário 2026: creme, logo oficial e estrelas douradas. */}
      <div className="relative overflow-hidden bg-cream text-ink print:hidden">
        {/* No celular ficam só as estrelas que não encostam no texto. */}
        <Sparkle className="absolute left-[6%] top-40 hidden h-12 w-12 text-gold sm:block" />
        <Sparkle className="absolute right-[12%] top-24 hidden h-8 w-8 text-natal sm:block" />
        <Sparkle className="absolute bottom-10 right-[10%] h-7 w-7 text-gold sm:right-[14%] sm:h-12 sm:w-12" />
        <Sparkle className="absolute bottom-20 left-[12%] hidden h-6 w-6 text-natal/70 sm:block" />

        <SiteHeader className="bg-transparent text-ink" darkLogo>
          <div className="flex items-center gap-4">
            {/* Leva ao painel; quem não está logado cai no login. */}
            <Link
              href="/admin"
              prefetch={false}
              className="rounded-full border-2 border-ink bg-white px-3.5 py-1.5 text-xs font-bold text-ink shadow-[2px_2px_0_var(--color-ink)] transition hover:-translate-y-px hover:bg-ink hover:text-white"
            >
              Área da equipe
            </Link>
          </div>
        </SiteHeader>

        <section className="relative mx-auto max-w-3xl px-4 pb-24 text-center">
          <Image
            src="/natal/angelim-vida-abencoada.png"
            alt="Missão Angelim e Instituto Social Vida Abençoada"
            width={416}
            height={83}
            unoptimized
            className="mx-auto h-8 w-auto sm:h-10"
          />

          <h1 className="mt-5">
            <Image
              src="/natal/logo-natal-solidario.png"
              alt="Natal Solidário"
              width={759}
              height={583}
              priority
              unoptimized
              className="mx-auto h-auto w-[280px] sm:w-[400px]"
            />
            <span className="sr-only"> · Doações para a Ceia de Natal 2026</span>
          </h1>

          <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-8">
            <p className="font-display text-[1.7rem] leading-[0.95] text-forest sm:text-left sm:text-3xl">
              14 a 17 de dezembro
              <span className="flex items-center justify-center gap-1.5 sm:justify-start">
                <Sparkle className="h-3 w-3 text-forest" />
                Lagoa do Piauí
                <Sparkle className="h-3 w-3 text-forest" />
              </span>
            </p>
            <a href="#doar" className="btn-natal px-6 py-3 text-sm">
              Faça sua doação
            </a>
          </div>

          <p className="mx-auto mt-7 max-w-xl text-pretty text-[15px] font-bold leading-snug text-forest sm:text-lg">
            Vamos fazer uma linda ceia de Natal para as famílias de Lagoa do Piauí! Você pode fazer parte
            disso: escolha quantos itens desejar e vamos juntos celebrar!
          </p>
        </section>
      </div>

      {/* Faixa vinho atrás do topo do formulário. */}
      <div className="relative flex-1 bg-cream print:bg-white">
        <div aria-hidden className="absolute inset-x-0 top-0 h-64 bg-natal-deep print:hidden" />
        <main id="doar" className="relative z-10 mx-auto -mt-12 w-full max-w-3xl scroll-mt-4 px-4 pb-16 print:mt-0">
          {/* Não espera o banco: a casca aparece na hora e só os valores carregam. */}
          <DonationForm data={loadFormData()} />
        </main>
      </div>

      <SiteFooter />
    </>
  );
}

// Saldo e configurações são lidos a cada visita (nunca em cache).
async function loadFormData(): Promise<FormData> {
  const supabase = await createClient();
  const [{ data: catalog }, { data: settings }] = await Promise.all([
    supabase.rpc("get_catalog"),
    supabase.from("settings").select("*").eq("id", 1).single(),
  ]);
  return catalog && settings ? { catalog: catalog as CatalogItem[], settings: settings as Settings } : null;
}
