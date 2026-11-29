# MovieRater

React/Vite-app med ekstern Supabase.

## Forudsætninger

- Docker Desktop med Linux-containere, eller Docker på en Linux-server.
- Docker Compose 2.24.4 eller nyere.

Start Docker, og kør lokale kommandoer fra projektmappen.

## Supabase

Hvis du ikke allerede har en `.env`, kopiér eksempel-filen:

```sh
cp .env.example .env
```

Udfyld `.env` med dit Supabase-projekts oplysninger:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_WITH_YOUR_PUBLIC_KEY
```

Commit ikke `.env`. Brug kun en offentlig publishable key; værdier med
`VITE_` kan læses i browseren. Brug aldrig secret keys eller databasepasswords.

Supabase er ekstern, og der startes ingen databasecontainer. Ændrer du disse
variabler, skal produktionsimaget bygges igen.

## Start lokalt

```sh
docker compose up --build -d
```

Åbn [http://localhost:8080](http://localhost:8080).

| Handling | Kommando |
| --- | --- |
| Status | `docker compose ps` |
| Healthcheck | `curl http://localhost:8080/health` |
| Logs | `docker compose logs -f` |
| Stop | `docker compose down` |

Containeren skal vise `healthy`, og healthcheck skal svare `OK`.
Brug `curl.exe` i Windows PowerShell. Kør startkommandoen igen efter kodeændringer.

## Development

Start Vite med hot reload:

```sh
docker compose -p movierater-dev -f docker-compose.dev.yml up --build -d
```

Åbn [http://localhost:5173](http://localhost:5173). Ændringer i `src/` vises
automatisk. Genkør med `--build` efter ændringer af dependencies.

Efter ændringer af `.env`:

```sh
docker compose -p movierater-dev -f docker-compose.dev.yml up -d --force-recreate
```

Stop development:

```sh
docker compose -p movierater-dev -f docker-compose.dev.yml down
```

## CI/CD

Opret disse repository variables på GitHub under
**Settings → Secrets and variables → Actions → Variables**:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_TMDB_API_KEY`
- `VITE_TMDB_BASE_URL`
- `VITE_TMDB_IMAGE_BASE`
- `VITE_OMDB_API_KEY`
- `VITE_OMDB_BASE_URL`
- `DEPLOY_ENABLED=false`, indtil produktionsserveren er klar.

Workflowet **CI / CD** i `.github/workflows/docker-publish.yml` har en enkel
rækkefølge med `needs`, som i undervisningseksemplet:

| Job | Hvornår og hvad? |
| --- | --- |
| `test` | Lint, typekontrol, tests med coverage, deployment-tests og browser-tests. |
| `docker` | Efter test på PR: byg Docker-image, kontrollér HTTP og scan for sårbarheder. Publicerer ikke. |
| `publish` | Efter test på main/versionstags: samme Docker-kontrol, publicering til GHCR og verificering af digest. |
| `deploy` | Efter publicering på main, når `DEPLOY_ENABLED=true`: kald deployment-workflowet. |

En fejl stopper de efterfølgende jobs. En åben PR udløser én kontrol pr.
opdatering; andre branches end `main` har ingen automatisk push-kontrol.
Ved **Run workflow** kan `publish` slås fra for kun at teste og bygge.
Eksisterende `VITE_` repository secrets virker også og har forrang over variables.

Frontend-buildet køres i Dockerfile, så CI undgår at bygge den samme frontend
en ekstra gang uden for Docker. Et eksisterende commit-image genbruges stadig.
Opdelingen i CI, continuous delivery og continuous deployment bygger på
[Lektion 08](docs/deployment.md#lektion-08). Der findes en oversigt med
sidereferencer i deploymentvejledningen.

Efter push/merge til `main` eller versionstags publiceres det testede image til
`ghcr.io/movierater/devops_movierater`. Commit-tags og versionsmærker gør det muligt
at finde en bestemt version; deployment bruger den præcise image-digest.

Trivy stopper release ved alle CRITICAL-fund og HIGH-fund med en rettelse.
Rapporter gemmes i GitHub Actions. Publicering bruger `GITHUB_TOKEN`.

## Deployment og HTTPS

Automatisk deployment er forberedt, men forsøger ingen serverforbindelse, før
`DEPLOY_ENABLED=true`. Production Environment kræver serverindstillinger,
SSH-nøgle og en verificeret hostkey. Der kan kræves manuel godkendelse på GitHub.

Serveren henter det godkendte image og starter det med Compose. Caddy håndterer
HTTPS på port 80/443 og sender trafik til Nginx på det interne Docker-netværk.
Healthcheck, hjemmeside og assets kontrolleres efter deployment.

Følg [serveropsætning og aktivering](docs/deployment.md) for GitHub Secrets,
Variables, GHCR-login, domæne, HTTPS og første deployment.

## Opdatering og rollback

Godkendte main-releases deployes automatisk, når deployment er aktiveret.
Ved fejl forsøges rollback til den tidligere verificerede release.

Manuel deployment og rollback køres gennem deployment-workflowets
**Run workflow** på `main`. Tidligere image-digests og konfigurationer bevares;
der kræves intet rebuild. Se [den trinvise vejledning](docs/deployment.md).

## Lokale kvalitetskontroller

Med Node og npm installeret samt en udfyldt `.env`:

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

App- og deployment-tests bruger mocks og kontakter ikke produktionsdatabasen.

Testene organiseres efter testniveau og funktionalitet:

```text
tests/
  unit/
    configuration/       # Validering af Supabase-konfiguration
    movies/              # Ratingvisning, skjulte film og hentning af flere sider
    preferences/         # Lokale valg, fejl og kontoskift
    reactions/           # Reaktioner (movie_reactions) og deres store
    taste/               # Smagsprofil, AI-klient, API-server og anbefalingslogik
  integration/
    movies/              # Rigtige API-adaptere, cache og UI sammen
    preferences/         # UI/store og repository/Supabase-klient
  e2e/                   # Brugerforløb i Chromium
  deployment/            # Deployment- og rollback-scenarier
  helpers/fixtures/      # Eksterne API-svar med kendte film og ratings
```

| Kommando | Indhold |
| --- | --- |
| `npm test` | Unit-tests og Node-tests i `scripts/` |
| `npm run test:integration:app` | Funktionelle integrationstests |
| `npm run test:integration:deploy` | Shell-tests af deployment |
| `npm run test:integration` | Begge integrationssuiter |
| `npm run test:coverage` | Unit- og integrationstests med samlet coverage |
| `npm run test:e2e` | Brugerforløb i en rigtig browser |

Coverage findes i `coverage/index.html`. Browser-tests indgår ikke i denne
coverage-måling. Installer Chromium én gang:

```sh
npx playwright install chromium
npm run test:e2e
npx playwright show-report
```

Integrationstestene kontrollerer bl.a. filmratings, søgning, detaljer, filtre,
ratingvalg og browsing ved fejl hos ratingudbyderen. Browser-testene kontrollerer
også, at valg overlever reload, at mindst én ratingkilde forbliver aktiv, og at
kontovalg indlæses og gemmes via den rigtige Supabase-klient. OAuth-login er
ikke automatiseret: kontotestene starter med en syntetisk session.

Eksterne HTTP-svar er fixtures; uventede eksterne requests får testene til at
fejle. Det beviser ikke persistence eller adgangspolitikker i en rigtig database.
En fremtidig `tests/database/`-suite kræver isoleret Supabase med schema og seeddata.
Taste-forløbet har fortsat unit-tests; fuld browserdækning er ikke tilføjet her.

Pipelineens `test`-job kører `npm run test:ci` (unit- og integrationstests med
coverage samt Node-tests), `npm run test:integration:deploy` og `npm run test:e2e`.
Coverage gemmes som workflow-artifakt. Ved browserfejl gemmes HTML-rapport,
screenshots og traces.

## Vedligeholdelse

Opdatér base-image-versioner og digests via en PR. Hold Node-versionen ens i
Dockerfilerne og `.nvmrc`, og gennemgå CI-kontrollerne og Trivy-rapporten.
Runtime-pakker opdateres med `apk upgrade --no-cache` inden for base-imagets
Alpine-version; base-imaget er fortsat fastlåst med version og digest.
Hent nye pakker ved at genbygge uden cache med `docker compose build --no-cache`
eller opdatere base-imagets digest. Trivy-kontrollen gælder fortsat.
