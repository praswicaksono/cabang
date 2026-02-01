# cabang

CLI to deploy and run apps with Docker using a simple zip + config flow.

## Install

```bash
bun install
```

## Run (development)

```bash
bun run index.ts --help
```

## Build (single binary)

```bash
bun build --compile index.ts --outfile cabang
```

## Commands

```bash
# Create the shared Docker network and proxy container
./cabang init

# Deploy a zip from a source directory into a target directory
./cabang deploy <name> --source ./artifacts --target ./deploy

# Stop and remove a deployed app
./cabang destroy <name> --target ./deploy
```

Notes:
- Containers are named `pr-<name>`.
- Deploy and hook containers run on the `cabang` Docker network.
- `deploy` expects `<name>.zip` in the source directory and a `cabang.json` inside the zip.

## cabang.json

Minimal example:

```json
{
  "runnerImage": "node:20-alpine",
  "workDir": "/app",
  "domain": ["{name}.example.com"],
  "exposed_port": 3000,
  "init": ["npm ci"],
  "beforeDeploy": ["npm run migrate"],
  "afterDeploy": ["echo deployed"],
  "env": { "NODE_ENV": "production" },
  "command": "node server.js"
}
```

Fields:
- `runnerImage`: Docker image used to run hooks and the app container.
- `workDir`: container working directory.
- `domain`: list of Caddy domains (use `{name}` placeholder).
- `exposed_port`: container port exposed to the proxy.
- `init`, `beforeDeploy`, `afterDeploy`: optional hook arrays.
- `env`: env var map.
- `command`: command executed inside the app container.

Type definition (required vs optional):

```ts
type CabangConfig = {
  runnerImage: string; // required
  workDir: string; // required
  domain: string[]; // required
  exposed_port: number; // required
  init?: string[];
  beforeDeploy?: string[];
  afterDeploy?: string[];
  beforeDestroy?: string[];
  env?: Record<string, string>;
  command?: string;
};
```

## GitHub Actions example (PR deploy)

This example zips the repo as `{pr_number}.zip`, uploads it to a server, and runs `deploy` over SSH.

```yaml
name: pr-deploy
on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Build zip
        run: |
          PR_NUMBER=${{ github.event.number }}
          ZIP_NAME="${PR_NUMBER}.zip"
          mkdir -p dist
          zip -r "dist/${ZIP_NAME}" .

      - name: Upload zip
        uses: appleboy/scp-action@v0.1.7
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          source: "dist/${{ github.event.number }}.zip"
          target: "/srv/cabang/artifacts"

      - name: Deploy over SSH
        uses: appleboy/ssh-action@v1.0.3
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          script: |
            cd /srv/cabang
            ./cabang deploy ${{ github.event.number }} --source ./artifacts --target ./deploy
```
