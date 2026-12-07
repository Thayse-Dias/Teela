-- Teela: estrutura do PAINEL ADMINISTRATIVO (Passo 9)
-- Roda depois do schema.sql. Pode ser executado várias vezes sem problema.

-- ─────────────────────────────────────────────────────────────
-- USUÁRIOS DO PAINEL: quem pode entrar para atender os chamados.
-- Guardamos só o HASH da senha (nunca a senha).
-- Perfis: leitor (só consulta) · operador (atende chamados) · admin (tudo)
-- ─────────────────────────────────────────────────────────────
create table if not exists admin_users (
  id            bigserial primary key,
  email         text not null unique,
  name          text not null,
  role          text not null check (role in ('leitor', 'operador', 'admin')),
  password_hash text not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

-- ─────────────────────────────────────────────────────────────
-- NOVAS COLUNAS NOS CHAMADOS (usadas nos próximos passos do painel)
--   assigned_to        quem é o responsável (e-mail)
--   version            controle para duas pessoas não sobrescreverem a edição uma da outra
--   first_response_at  quando a equipe tomou a primeira ação
--   resolved_at        quando foi concluído ou cancelado
--   resolution         SOLUÇÃO APLICADA (o coração do histórico de manutenção)
--   executed_by        quem executou o serviço
--   resolution_notes   observações finais
-- ─────────────────────────────────────────────────────────────
alter table tickets add column if not exists assigned_to       text;
alter table tickets add column if not exists version           integer not null default 1;
alter table tickets add column if not exists first_response_at timestamptz;
alter table tickets add column if not exists resolved_at       timestamptz;
alter table tickets add column if not exists resolution        text;
alter table tickets add column if not exists executed_by       text;
alter table tickets add column if not exists resolution_notes  text;

create index if not exists tickets_responsavel_idx on tickets (assigned_to) where assigned_to is not null;
create index if not exists tickets_concluido_idx on tickets (resolved_at) where resolved_at is not null;

-- ─────────────────────────────────────────────────────────────
-- TRILHA DE AUDITORIA: quem mudou o quê, quando e por quê.
-- É também o histórico de cada chamado, visível na tela de detalhes.
-- ─────────────────────────────────────────────────────────────
create table if not exists ticket_events (
  id         bigserial primary key,
  ticket_id  bigint not null references tickets(id) on delete cascade,
  actor      text not null,
  action     text not null check (action in ('status', 'priority', 'assign', 'note', 'resolution')),
  old_value  text,
  new_value  text,
  note       text,
  created_at timestamptz not null default now()
);
create index if not exists ticket_events_chamado_idx on ticket_events (ticket_id, id);

-- Segurança (Supabase): bloqueia o acesso às tabelas novas pela API pública
alter table admin_users   enable row level security;
alter table ticket_events enable row level security;
