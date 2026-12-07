-- Teela: confirmação antes de abrir o chamado ("Está correto?") e protocolo no formato MNT-2026-1247
-- Roda depois dos outros arquivos. Pode ser executado várias vezes sem problema.

-- O RASCUNHO do chamado: os dados que o Teela entendeu e que aguardam o "sim" da pessoa.
-- Fica na própria conversa e some quando ela termina.
alter table sessions add column if not exists draft jsonb;

-- Protocolo com 4 dígitos no mínimo (MNT-2026-0001 ... MNT-2026-1247 ... MNT-2026-10000).
-- Os protocolos já existentes (6 dígitos) continuam válidos.
alter table tickets alter column protocol set default
  ('MNT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('ticket_protocol_seq')::text, 4, '0'));
