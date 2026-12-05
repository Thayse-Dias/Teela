-- Teela: estrutura do banco de dados (PostgreSQL / Supabase)
-- Pode ser executado várias vezes sem problema ("if not exists").

-- ─────────────────────────────────────────────────────────────
-- 1) SESSÕES: uma "conversa em andamento" com uma pessoa.
--    Cada pessoa tem a sua; o contexto de um nunca se mistura com o de outro.
-- ─────────────────────────────────────────────────────────────
create table if not exists sessions (
  id               uuid primary key default gen_random_uuid(),
  phone            text not null,
  started_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  closed_at        timestamptz
);
create index if not exists sessions_abertas_idx
  on sessions (phone, last_activity_at desc) where closed_at is null;

-- ─────────────────────────────────────────────────────────────
-- 2) MENSAGENS: o histórico de cada sessão (a IA precisa lembrar do que já foi dito).
-- ─────────────────────────────────────────────────────────────
create table if not exists messages (
  id         bigserial primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_sessao_idx on messages (session_id, id);

-- ─────────────────────────────────────────────────────────────
-- 3) MENSAGENS JÁ PROCESSADAS: evita abrir chamado duplicado quando a Meta reenvia a mesma mensagem.
-- ─────────────────────────────────────────────────────────────
create table if not exists processed_messages (
  wa_message_id text primary key,
  phone         text not null,
  received_at   timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- 4) CHAMADOS: as solicitações de manutenção.
--    O protocolo (MNT-2026-000001) é gerado pelo próprio banco, então nunca se repete.
-- ─────────────────────────────────────────────────────────────
create sequence if not exists ticket_protocol_seq start 1;

create table if not exists tickets (
  id              bigserial primary key,
  protocol        text not null unique
                  default ('MNT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('ticket_protocol_seq')::text, 6, '0')),
  requester_phone text not null,
  category        text not null check (category in ('Elétrica','Hidráulica','Climatização','Civil','Equipamentos','Outros')),
  priority        text not null check (priority in ('baixa','media','alta','critica')),
  priority_reason text,
  status          text not null default 'aberto' check (status in ('aberto','em_andamento','aguardando','concluido','cancelado')),
  location        text not null,
  equipment       text not null,
  description     text not null,
  source          text not null default 'whatsapp',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists tickets_solicitante_idx on tickets (requester_phone, created_at desc);
create index if not exists tickets_situacao_idx on tickets (status, priority);

-- Atualiza "updated_at" automaticamente sempre que o chamado muda
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists tickets_set_updated_at on tickets;
create trigger tickets_set_updated_at
  before update on tickets
  for each row execute function set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 5) ENCAMINHAMENTOS: conversas que precisam de uma pessoa da equipe.
-- ─────────────────────────────────────────────────────────────
create table if not exists escalations (
  id              bigserial primary key,
  ticket_id       bigint references tickets(id) on delete set null,
  requester_phone text not null,
  reason          text not null,
  status          text not null default 'pendente' check (status in ('pendente','em_atendimento','resolvido')),
  created_at      timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- 6) PROCEDIMENTOS: os documentos AUTORIZADOS que a IA pode consultar.
--    Fora daqui, a IA não pode responder dúvidas operacionais.
-- ─────────────────────────────────────────────────────────────
-- Remove acentos e põe em minúsculas ("Horário" -> "horario"), para a busca achar
-- mesmo quando a pessoa digita sem acento (comum no WhatsApp).
create or replace function norm_pt(t text) returns text
language sql immutable parallel safe as $$
  select translate(lower(t), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

create table if not exists procedures (
  id         bigserial primary key,
  title      text not null,
  content    text not null,
  active     boolean not null default true,
  updated_at timestamptz not null default now(),
  search     tsvector generated always as (to_tsvector('portuguese', norm_pt(title || ' ' || content))) stored
);
create index if not exists procedures_busca_idx on procedures using gin (search);

-- ─────────────────────────────────────────────────────────────
-- SEGURANÇA (Supabase): bloqueia o acesso às tabelas pela API pública do Supabase.
-- O Teela acessa direto pelo servidor, com a senha do banco, e não é afetado.
-- ─────────────────────────────────────────────────────────────
alter table sessions           enable row level security;
alter table messages           enable row level security;
alter table processed_messages enable row level security;
alter table tickets            enable row level security;
alter table escalations        enable row level security;
alter table procedures         enable row level security;