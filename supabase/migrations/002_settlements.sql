create table public.settlements (
  id           uuid default gen_random_uuid() primary key,
  payer_id     uuid references public.profiles(id) on delete cascade not null,
  receiver_id  uuid references public.profiles(id) on delete cascade not null,
  amount_cents integer not null check (amount_cents > 0),
  note         text,
  settled_at   timestamptz default now(),
  created_at   timestamptz default now(),
  constraint settlements_not_self check (payer_id <> receiver_id)
);

create index settlements_payer_id_idx    on public.settlements (payer_id);
create index settlements_receiver_id_idx on public.settlements (receiver_id);
create index settlements_settled_at_idx  on public.settlements (settled_at desc);

alter table public.settlements enable row level security;

create policy "settlements_select_all"
  on public.settlements for select
  using (true);

create policy "settlements_insert_payer"
  on public.settlements for insert
  with check (auth.uid() = payer_id);
