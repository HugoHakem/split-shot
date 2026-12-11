{ mpkgs }:

self: super: {
    # pnpm 10 to match package.json's packageManager (pnpm 12 changes the lockfile).
    pnpm = mpkgs.pnpm_10;
    nodejs_22 = mpkgs.nodejs_22;
    # Open-source container engine for the local Supabase stack (Docker Desktop is not allowed on EBI devices).
    colima = mpkgs.colima;
    docker-client = mpkgs.docker-client;
}
