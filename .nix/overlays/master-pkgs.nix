{ mpkgs }:

self: super: {
    # pnpm 10 to match package.json's packageManager (pnpm 12 changes the lockfile).
    pnpm = mpkgs.pnpm_10;
    # Open-source container engine for the local Supabase stack (no Docker Desktop licence needed).
    colima = mpkgs.colima;
    docker-client = mpkgs.docker-client;
}
