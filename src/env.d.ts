/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL: string
  readonly PUBLIC_SUPABASE_PUBLISHABLE_KEY: string
  readonly SUPABASE_SERVICE_ROLE_KEY?: string
  readonly DEV_BYPASS_AUTH?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare namespace App {
  interface Locals {
    session: import('@supabase/supabase-js').Session | null
    user: import('@supabase/supabase-js').User | null
    supabase: import('@supabase/supabase-js').SupabaseClient
    group: import('./types').UserGroup | null
  }
}
